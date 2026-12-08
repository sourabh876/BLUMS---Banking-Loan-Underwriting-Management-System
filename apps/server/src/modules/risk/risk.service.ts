import { Types, type HydratedDocument } from "mongoose";

import {
  riskEvaluationInputSchema,
  riskPaginationSchema,
  type RiskEvaluation,
  type RiskEvaluationInput,
  type RiskPolicy,
} from "@blums/shared";

import {
  getAssessmentByApplicationId,
  AssessmentServiceError,
} from "../assessment/assessment.service.js";

import {
  getLatestEligibility,
  EligibilityServiceError,
} from "../eligibility/eligibility.service.js";

import { RiskModel } from "./risk.model.js";
import { evaluateRisk } from "./risk.scorecard.js";

import type {
  CalculateRiskBody,
  RiskListQuery,
} from "./risk.validation.js";

// 1. Service error codes

export type RiskErrorCode =
  | "INVALID_APPLICATION_ID"
  | "INVALID_RISK_ID"
  | "INVALID_ANALYST_ID"
  | "APPLICATION_NOT_FOUND"
  | "ASSESSMENT_NOT_FOUND"
  | "ASSESSMENT_NOT_READY"
  | "ELIGIBILITY_NOT_FOUND"
  | "STALE_ELIGIBILITY"
  | "POLICY_NOT_FOUND"
  | "INVALID_RISK_DATA"
  | "INVALID_PAGINATION"
  | "RISK_NOT_FOUND"
  | "RISK_CONFLICT"
  | "RISK_DEPENDENCY_UNAVAILABLE";

// 2. Custom service error

export class RiskServiceError extends Error {
  public readonly status: number;

  constructor(
    public readonly code: RiskErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = "RiskServiceError";
    this.status = statusCode;
  }
}

// 3. Trusted application and policy providers

export interface RiskApplicationData {
  applicationId: string;
  creditScore: number | null;
}

export interface RiskDependencies {
  getApplicationById: (
    applicationId: string,
  ) => Promise<RiskApplicationData | null>;

  getRiskPolicy: (
    loanType: string,
  ) => Promise<RiskPolicy | null>;
}

// 4. Pagination response

export interface PaginatedRiskResponse {
  data: RiskEvaluation[];

  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

// 5. Validate MongoDB identifiers

const validateObjectId = (
  value: string,
  code: RiskErrorCode,
  field: string,
): string => {
  const normalized = value.trim();

  if (!/^[a-fA-F0-9]{24}$/.test(normalized)) {
    throw new RiskServiceError(
      code,
      `Invalid ${field}`,
      400,
    );
  }

  return new Types.ObjectId(normalized).toHexString();
};

// 6. Convert MongoDB document to shared response

type RiskRecord = Omit<
  RiskEvaluation,
  "id" | "evaluatedAt" | "createdAt" | "updatedAt"
> & {
  evaluatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const toRiskResponse = (
  document: HydratedDocument<RiskRecord>,
): RiskEvaluation => {
  const record = document.toObject();

  return {
    id: document._id.toString(),

    applicationId: record.applicationId,

    financialAssessmentId:
      record.financialAssessmentId,

    eligibilityId: record.eligibilityId,

    applicant: record.applicant,
    financials: record.financials,

    financialAssessmentStatus:
      record.financialAssessmentStatus,

    financialAssessmentFlags:
      record.financialAssessmentFlags,

    eligibility: record.eligibility,
    eligibilityStatus: record.eligibilityStatus,

    policy: record.policy,

    scoreBreakdown: record.scoreBreakdown,
    riskGrade: record.riskGrade,
    recommendation: record.recommendation,
    reasons: record.reasons,

    ...(record.remarks !== undefined
      ? { remarks: record.remarks }
      : {}),

    evaluatedBy: record.evaluatedBy,

    evaluatedAt: record.evaluatedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
};

// 7. Retrieve existing assessment

const getRequiredAssessment = async (
  applicationId: string,
) => {
  try {
    return await getAssessmentByApplicationId(
      applicationId,
    );
  } catch (error: unknown) {
    if (
      error instanceof AssessmentServiceError &&
      error.code === "ASSESSMENT_NOT_FOUND"
    ) {
      throw new RiskServiceError(
        "ASSESSMENT_NOT_FOUND",
        "Financial assessment must be completed first",
        404,
      );
    }

    throw error;
  }
};

// 8. Retrieve latest eligibility

const getRequiredEligibility = async (
  applicationId: string,
) => {
  try {
    return await getLatestEligibility(applicationId);
  } catch (error: unknown) {
    if (
      error instanceof EligibilityServiceError &&
      error.code === "ELIGIBILITY_NOT_FOUND"
    ) {
      throw new RiskServiceError(
        "ELIGIBILITY_NOT_FOUND",
        "Eligibility calculation must be completed first",
        404,
      );
    }

    throw error;
  }
};

// 9. Create or update risk evaluation

export const createOrUpdateRisk = async (
  input: CalculateRiskBody,
  evaluatedBy: string,
  dependencies: RiskDependencies,
): Promise<RiskEvaluation> => {
  const applicationId = validateObjectId(
    input.applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const analystId = validateObjectId(
    evaluatedBy,
    "INVALID_ANALYST_ID",
    "analyst ID",
  );

  // Verify required providers

  if (
    !dependencies ||
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getRiskPolicy !== "function"
  ) {
    throw new RiskServiceError(
      "RISK_DEPENDENCY_UNAVAILABLE",
      "Risk application or policy provider is unavailable",
      503,
    );
  }

  // Retrieve independent records in parallel

  const [application, assessment, eligibility] =
    await Promise.all([
      dependencies.getApplicationById(applicationId),
      getRequiredAssessment(applicationId),
      getRequiredEligibility(applicationId),
    ]);

  // Verify application

  if (!application) {
    throw new RiskServiceError(
      "APPLICATION_NOT_FOUND",
      "Loan application not found",
      404,
    );
  }

  if (
    application.applicationId.toLowerCase() !==
      applicationId ||
    assessment.applicationId.toLowerCase() !==
      applicationId ||
    eligibility.applicationId.toLowerCase() !==
      applicationId
  ) {
    throw new RiskServiceError(
      "INVALID_RISK_DATA",
      "Application records do not match",
      422,
    );
  }

  // Verify financial assessment status

  if (assessment.status !== "COMPLETED") {
    throw new RiskServiceError(
      "ASSESSMENT_NOT_READY",
      "Financial assessment must be completed and reviewed",
      409,
    );
  }

  // Prevent risk evaluation using outdated eligibility

  if (
    eligibility.financialAssessmentId !== assessment.id ||
    new Date(assessment.updatedAt).getTime() >
      new Date(eligibility.calculatedAt).getTime()
  ) {
    throw new RiskServiceError(
      "STALE_ELIGIBILITY",
      "Financial assessment has changed. Recalculate eligibility",
      409,
    );
  }

  // Retrieve trusted risk policy

  const policy = await dependencies.getRiskPolicy(
    eligibility.loan.loanType,
  );

  if (!policy) {
    throw new RiskServiceError(
      "POLICY_NOT_FOUND",
      "Risk policy not found for the selected loan type",
      404,
    );
  }

  // Prepare risk evaluation input

  const riskInput: RiskEvaluationInput = {
    applicationId,

    applicant: {
      creditScore: application.creditScore,

      employmentDurationMonths:
        assessment.income.employmentDurationMonths,
    },

    financials: {
      totalMonthlyIncome:
        assessment.metrics.totalMonthlyIncome,

      netWorth: assessment.metrics.netWorth,
    },

    financialAssessmentStatus: assessment.status,

    financialAssessmentFlags: assessment.flags,

    eligibility: {
      projectedFOIR:
        eligibility.metrics.projectedFOIR,

      requestedEMI:
        eligibility.metrics.requestedEMI,

      residualIncomeAfterEMI:
        eligibility.metrics.residualIncomeAfterEMI,
    },

    eligibilityStatus: eligibility.status,

    policy,
  };

  // Validate trusted data

  const validation =
    riskEvaluationInputSchema.safeParse(riskInput);

  if (!validation.success) {
    throw new RiskServiceError(
      "INVALID_RISK_DATA",
      "Application, assessment, eligibility or policy data is invalid",
      422,
    );
  }

  // Calculate risk on the server

  const result = evaluateRisk(validation.data);

  // Prepare database record

  const riskData = {
    ...validation.data,
    ...result,

    financialAssessmentId: assessment.id,
    eligibilityId: eligibility.id,

    evaluatedBy: analystId,
    evaluatedAt: new Date(),
  };

  try {
    // Atomic create or update operation

    const document = await RiskModel.findOneAndUpdate(
      { applicationId },
      { $set: riskData },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ).exec();

    if (!document) {
      throw new RiskServiceError(
        "RISK_CONFLICT",
        "Risk evaluation could not be saved",
        409,
      );
    }

    return toRiskResponse(document);
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new RiskServiceError(
        "RISK_CONFLICT",
        "Concurrent risk evaluation detected. Please retry",
        409,
      );
    }

    throw error;
  }
};

// 10. Retrieve risk evaluation by record ID

export const getRiskById = async (
  riskId: string,
): Promise<RiskEvaluation> => {
  const normalizedId = validateObjectId(
    riskId,
    "INVALID_RISK_ID",
    "risk ID",
  );

  const document = await RiskModel.findById(
    normalizedId,
  ).exec();

  if (!document) {
    throw new RiskServiceError(
      "RISK_NOT_FOUND",
      "Risk evaluation record not found",
      404,
    );
  }

  return toRiskResponse(document);
};

// 11. Retrieve risk evaluation by application ID

export const getRiskByApplicationId = async (
  applicationId: string,
): Promise<RiskEvaluation> => {
  const normalizedId = validateObjectId(
    applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const document = await RiskModel.findOne({
    applicationId: normalizedId,
  }).exec();

  if (!document) {
    throw new RiskServiceError(
      "RISK_NOT_FOUND",
      "Risk evaluation not found for this application",
      404,
    );
  }

  return toRiskResponse(document);
};

// 12. Retrieve paginated risk evaluations

export const getAllRiskEvaluations = async (
  query: RiskListQuery,
): Promise<PaginatedRiskResponse> => {
  const validation = riskPaginationSchema.safeParse(query);

  if (!validation.success) {
    throw new RiskServiceError(
      "INVALID_PAGINATION",
      "Invalid pagination parameters",
      400,
    );
  }

  const { page, limit } = validation.data;

  const skip = (page - 1) * limit;

  const [documents, total] = await Promise.all([
    RiskModel.find()
      .sort({
        evaluatedAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .exec(),

    RiskModel.countDocuments().exec(),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data: documents.map(toRiskResponse),

    pagination: {
      page,
      limit,
      total,
      totalPages,

      hasNextPage: page < totalPages,

      hasPreviousPage:
        totalPages > 0 && page > 1,
    },
  };
};

// 13. Check whether risk evaluation exists

export const riskExists = async (
  applicationId: string,
): Promise<boolean> => {
  const normalizedId = validateObjectId(
    applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const document = await RiskModel.exists({
    applicationId: normalizedId,
  }).exec();

  return document !== null;
};

// 14. Export service functions

export const riskService = {
  createOrUpdateRisk,
  getRiskById,
  getRiskByApplicationId,
  getAllRiskEvaluations,
  riskExists,
};