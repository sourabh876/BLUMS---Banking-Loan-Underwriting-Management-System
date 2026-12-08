
/**
 * BLUMS - Financial Assessment Service
 * Part B: Decision & Analytics
 */

import type { FinancialAssessment } from "@blums/shared";

import { calculateFinancialAssessment } from "./assessment.calculator.js";

import {
  FinancialAssessmentModel,
  type FinancialAssessmentDocument,
} from "./assessment.model.js";

import type {
  CreateAssessmentInput,
} from "./assessment.validation.js";

// 1. Service error codes
export type AssessmentErrorCode =
  | "ASSESSMENT_NOT_FOUND"
  | "INVALID_APPLICATION_ID"
  | "INVALID_ANALYST_ID"
  | "ASSESSMENT_CONFLICT";

// 2. Custom service error
export class AssessmentServiceError extends Error {
  constructor(
    public readonly code: AssessmentErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "AssessmentServiceError";
  }
}

// 3. Validate required identifiers
const validateIdentifier = (
  value: string,
  field: "applicationId" | "assessedBy",
): string => {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    throw new AssessmentServiceError(
      field === "applicationId"
        ? "INVALID_APPLICATION_ID"
        : "INVALID_ANALYST_ID",
      `${field} is required`,
      400,
    );
  }

  return normalizedValue;
};

// 4. Detect MongoDB duplicate key errors
const isDuplicateKeyError = (
  error: unknown,
): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
};

// 5. Convert MongoDB document to shared response type
const toAssessmentResponse = (
  document: FinancialAssessmentDocument,
): FinancialAssessment => {
  const record = document.toObject();

  return {
    id: document._id.toString(),
    applicationId: record.applicationId,

    income: record.income,
    expenses: record.expenses,
    assets: record.assets,
    liabilities: record.liabilities,

    proposedEMI: record.proposedEMI,

    metrics: record.metrics,
    status: record.status,
    flags: record.flags,

    assessedBy: record.assessedBy,
    remarks: record.remarks,

    assessedAt: record.assessedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
};

// 6. Create or update financial assessment
export const createOrUpdateAssessment = async (
  input: CreateAssessmentInput,
  assessedBy: string,
): Promise<FinancialAssessment> => {
  const applicationId = validateIdentifier(
    input.applicationId,
    "applicationId",
  );

  const analystId = validateIdentifier(
    assessedBy,
    "assessedBy",
  );

  const financialInput = {
    applicationId,
    income: input.income,
    expenses: input.expenses,
    assets: input.assets,
    liabilities: input.liabilities,
    proposedEMI: input.proposedEMI,
  };

  // Calculate metrics on the server
  const result = calculateFinancialAssessment(
    financialInput,
  );

  // Prepare database record
  const assessmentData = {
    ...financialInput,

    metrics: result.metrics,
    status: result.status,
    flags: result.flags,

    assessedBy: analystId,
    remarks: input.remarks,
    assessedAt: new Date(),
  };

  try {
    // Find existing assessment
    const existingAssessment =
      await FinancialAssessmentModel.findOne({
        applicationId,
      }).exec();

    // Update existing assessment
    if (existingAssessment) {
      existingAssessment.set(assessmentData);

      const updatedAssessment =
        await existingAssessment.save();

      return toAssessmentResponse(
        updatedAssessment,
      );
    }

    // Create a new assessment
    const newAssessment =
      await FinancialAssessmentModel.create(
        assessmentData,
      );

    return toAssessmentResponse(newAssessment);
  } catch (error: unknown) {
    // Handle concurrent duplicate creation
    if (isDuplicateKeyError(error)) {
      throw new AssessmentServiceError(
        "ASSESSMENT_CONFLICT",
        "An assessment already exists for this application. Please retry.",
        409,
      );
    }

    // Preserve unexpected database errors
    throw error;
  }
};

// 7. Retrieve assessment by application ID
export const getAssessmentByApplicationId = async (
  applicationId: string,
): Promise<FinancialAssessment> => {
  const normalizedId = validateIdentifier(
    applicationId,
    "applicationId",
  );

  const assessment =
    await FinancialAssessmentModel.findOne({
      applicationId: normalizedId,
    }).exec();

  if (!assessment) {
    throw new AssessmentServiceError(
      "ASSESSMENT_NOT_FOUND",
      "Financial assessment not found for this application",
      404,
    );
  }

  return toAssessmentResponse(assessment);
};

// 8. Check whether an assessment exists
export const assessmentExists = async (
  applicationId: string,
): Promise<boolean> => {
  const normalizedId = validateIdentifier(
    applicationId,
    "applicationId",
  );

  const assessment =
    await FinancialAssessmentModel.exists({
      applicationId: normalizedId,
    }).exec();

  return assessment !== null;
};

// 9. Export service functions
export const assessmentService = {
  createOrUpdateAssessment,
  getAssessmentByApplicationId,
  assessmentExists,
};
