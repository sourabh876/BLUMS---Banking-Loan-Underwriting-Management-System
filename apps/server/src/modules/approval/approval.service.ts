import { Types } from "mongoose";

import {
  ApprovalStatus,
  RiskGrade,
  approvalInputSchema,
  approvalDecisionSchema,
  approvalQuerySchema,
  type ApprovalInput,
  type ApprovalDecisionInput,
  type ApprovalQuery,
} from "@blums/shared";

import {
  getAssessmentByApplicationId,
} from "../assessment/assessment.service.js";

import {
  getLatestEligibility,
} from "../eligibility/eligibility.service.js";

import {
  getRiskByApplicationId,
} from "../risk/risk.service.js";

import { LoanApplication } from "../loan-applications/loan-application.model.js";
import { ApprovalModel } from "./approval.model.js";

import {
  canTransition,
  createApprovalHistory,
  processApprovalDecision,
} from "./approval.workflow.js";

// 1. Custom service error

export class ApprovalServiceError extends Error {
  public readonly status: number;

  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = "ApprovalServiceError";
    this.status = statusCode;
  }
}

// 2. Trusted application provider

export interface ApprovalDependencies {
  getApplicationById: (
    applicationId: string,
  ) => Promise<{ applicationId: string } | null>;
}

const defaultApprovalDependencies: ApprovalDependencies = {
  getApplicationById: async (applicationId) => {
    const application = await LoanApplication.findOne({
      _id: applicationId,
      status: { $ne: "DRAFT" },
    })
      .select("_id")
      .lean();

    return application
      ? { applicationId: String(application._id) }
      : null;
  },
};

// 3. Validate MongoDB identifiers

const validateObjectId = (
  value: string,
  field: string,
): string => {
  if (!/^[a-fA-F0-9]{24}$/.test(value.trim())) {
    throw new ApprovalServiceError(
      "INVALID_ID",
      `Invalid ${field}`,
      400,
    );
  }

  return new Types.ObjectId(value.trim()).toHexString();
};

// 4. Verify application existence

const verifyApplication = async (
  applicationId: string,
  dependencies: ApprovalDependencies,
): Promise<void> => {
  if (
    !dependencies ||
    typeof dependencies.getApplicationById !== "function"
  ) {
    throw new ApprovalServiceError(
      "APPROVAL_DEPENDENCY_UNAVAILABLE",
      "Application provider is unavailable",
      503,
    );
  }

  const application =
    await dependencies.getApplicationById(applicationId);

  if (
    !application ||
    application.applicationId.toLowerCase() !== applicationId
  ) {
    throw new ApprovalServiceError(
      "APPLICATION_NOT_FOUND",
      "Loan application not found",
      404,
    );
  }
};

// 5. Retrieve and verify underwriting results

const getRequiredRecords = async (
  applicationId: string,
) => {
  const [assessment, eligibility, risk] =
    await Promise.all([
      getAssessmentByApplicationId(applicationId),
      getLatestEligibility(applicationId),
      getRiskByApplicationId(applicationId),
    ]);

  if (
    assessment.applicationId !== applicationId ||
    eligibility.applicationId !== applicationId ||
    risk.applicationId !== applicationId
  ) {
    throw new ApprovalServiceError(
      "RECORD_MISMATCH",
      "Underwriting records do not match",
      409,
    );
  }

  if (assessment.status !== "COMPLETED") {
    throw new ApprovalServiceError(
      "ASSESSMENT_NOT_READY",
      "Financial assessment must be completed first",
      409,
    );
  }

  if (
    eligibility.financialAssessmentId !== assessment.id ||
    new Date(assessment.updatedAt).getTime() >
      new Date(eligibility.calculatedAt).getTime()
  ) {
    throw new ApprovalServiceError(
      "STALE_ELIGIBILITY",
      "Recalculate eligibility before approval",
      409,
    );
  }

  if (
    risk.financialAssessmentId !== assessment.id ||
    risk.eligibilityId !== eligibility.id ||
    new Date(eligibility.updatedAt).getTime() >
      new Date(risk.evaluatedAt).getTime() ||
    new Date(assessment.updatedAt).getTime() >
      new Date(risk.evaluatedAt).getTime()
  ) {
    throw new ApprovalServiceError(
      "STALE_RISK",
      "Risk evaluation must be recalculated",
      409,
    );
  }

  return { assessment, eligibility, risk };
};

// 6. Retrieve approval document

const getApprovalDocument = async (
  approvalId: string,
) => {
  const id = validateObjectId(
    approvalId,
    "approval ID",
  );

  const document =
    await ApprovalModel.findById(id).exec();

  if (!document) {
    throw new ApprovalServiceError(
      "APPROVAL_NOT_FOUND",
      "Approval record not found",
      404,
    );
  }

  return document;
};

// 7. Initiate approval

export const createApproval = async (
  input: ApprovalInput,
  initiatedBy: string,
  dependencies: ApprovalDependencies = defaultApprovalDependencies,
) => {
  const validation =
    approvalInputSchema.safeParse(input);

  if (!validation.success) {
    throw new ApprovalServiceError(
      "INVALID_APPROVAL_INPUT",
      "Invalid approval input",
      400,
    );
  }

  const applicationId = validateObjectId(
    validation.data.applicationId,
    "application ID",
  );

  const userId = validateObjectId(
    initiatedBy,
    "user ID",
  );

  await verifyApplication(
    applicationId,
    dependencies,
  );

  const { assessment, eligibility, risk } =
    await getRequiredRecords(applicationId);

  const existing = await ApprovalModel.exists({
    applicationId,
  }).exec();

  if (existing) {
    throw new ApprovalServiceError(
      "APPROVAL_ALREADY_EXISTS",
      "Approval already exists for this application",
      409,
    );
  }

  try {
    return await ApprovalModel.create({
      applicationId,
      assessmentId: assessment.id,
      eligibilityId: eligibility.id,
      riskId: risk.id,

      status: ApprovalStatus.PENDING,

      initiatedBy: userId,
      history: [],
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new ApprovalServiceError(
        "APPROVAL_CONFLICT",
        "Approval already exists",
        409,
      );
    }

    throw error;
  }
};

// 8. Start or resume approval review

export const startApprovalReview = async (
  approvalId: string,
  performedBy: string,
  dependencies: ApprovalDependencies = defaultApprovalDependencies,
  remarks?: string,
) => {
  const userId = validateObjectId(
    performedBy,
    "reviewer ID",
  );

  const document =
    await getApprovalDocument(approvalId);

    // Prevent the initiator from reviewing their own approval
if (document.initiatedBy.toString() === userId) {
  throw new ApprovalServiceError(
    "SELF_REVIEW_NOT_ALLOWED",
    "The initiator cannot review their own approval",
    403,
  );
}

  const currentStatus =
    document.status as ApprovalStatus;

  if (
    !canTransition(
      currentStatus,
      ApprovalStatus.UNDER_REVIEW,
    )
  ) {
    throw new ApprovalServiceError(
      "INVALID_TRANSITION",
      "Approval cannot be moved to review",
      409,
    );
  }

  const applicationId =
    document.applicationId.toString();

  await verifyApplication(
    applicationId,
    dependencies,
  );

  const { assessment, eligibility, risk } =
    await getRequiredRecords(applicationId);

  const history = createApprovalHistory(
    currentStatus,
    ApprovalStatus.UNDER_REVIEW,
    userId,
    remarks,
  );

  document.set({
    status: ApprovalStatus.UNDER_REVIEW,
    assignedTo: userId,

    assessmentId: assessment.id,
    eligibilityId: eligibility.id,
    riskId: risk.id,
  });

  document.history.push({
    ...history,
    performedBy: new Types.ObjectId(userId),
  });

  return document.save();
};

// 9. Process approval decision

export const updateApprovalDecision = async (
  approvalId: string,
  input: ApprovalDecisionInput,
  decidedBy: string,
  dependencies: ApprovalDependencies = defaultApprovalDependencies,
) => {
  const validation =
    approvalDecisionSchema.safeParse(input);

  if (!validation.success) {
    throw new ApprovalServiceError(
      "INVALID_DECISION",
      "Invalid decision or missing remarks",
      400,
    );
  }

  const userId = validateObjectId(
    decidedBy,
    "approver ID",
  );

  const document =
    await getApprovalDocument(approvalId);

    // Prevent the initiator from reviewing their own approval
if (document.initiatedBy.toString() === userId) {
  throw new ApprovalServiceError(
    "SELF_REVIEW_NOT_ALLOWED",
    "The initiator cannot review their own approval",
    403,
  );
}

  const currentStatus =
    document.status as ApprovalStatus;

  const { decision, remarks } = validation.data;

  if (!canTransition(currentStatus, decision)) {
    throw new ApprovalServiceError(
      "INVALID_TRANSITION",
      "Approval decision is not allowed",
      409,
    );
  }

  // Prevent self-approval

  if (document.initiatedBy.toString() === userId) {
    throw new ApprovalServiceError(
      "SELF_APPROVAL_NOT_ALLOWED",
      "The initiator cannot make the approval decision",
      403,
    );
  }

  if (document.assignedTo?.toString() !== userId) {
    throw new ApprovalServiceError(
      "APPROVER_NOT_ASSIGNED",
      "Only the assigned approver can make a decision",
      403,
    );
  }

  const applicationId =
    document.applicationId.toString();

  await verifyApplication(
    applicationId,
    dependencies,
  );

  const { assessment, eligibility, risk } =
    await getRequiredRecords(applicationId);

  // Verify records have not changed

  if (
    document.assessmentId.toString() !== assessment.id ||
    document.eligibilityId.toString() !== eligibility.id ||
    document.riskId.toString() !== risk.id ||
    new Date(assessment.updatedAt).getTime() >
      document.updatedAt.getTime() ||
    new Date(eligibility.updatedAt).getTime() >
      document.updatedAt.getTime() ||
    new Date(risk.updatedAt).getTime() >
      document.updatedAt.getTime()
  ) {
    throw new ApprovalServiceError(
      "STALE_APPROVAL",
      "Underwriting results have changed. Review required",
      409,
    );
  }

  // Verify eligibility and risk before approval

  if (decision === ApprovalStatus.APPROVED) {
    if (eligibility.status !== "ELIGIBLE") {
      throw new ApprovalServiceError(
        "APPLICANT_NOT_ELIGIBLE",
        "Applicant does not meet approval requirements",
        409,
      );
    }

   if (
  risk.riskGrade === RiskGrade.UNCLASSIFIED ||
  risk.recommendation !== "RECOMMEND_APPROVAL"
) {
      throw new ApprovalServiceError(
        "RISK_APPROVAL_BLOCKED",
        "Risk evaluation does not recommend approval",
        409,
      );
    }
  }

  const history = processApprovalDecision(
    currentStatus,
    validation.data,
    userId,
  );

  document.set({
    status: decision,
    decidedBy: userId,
    decidedAt: new Date(),
    remarks,
  });

  document.history.push({
    ...history,
    performedBy: new Types.ObjectId(userId),
  });

  return document.save();
};

// 10. Retrieve approval by ID

export const getApprovalById = async (
  approvalId: string,
) => {
  return getApprovalDocument(approvalId);
};

// 11. Retrieve approval by application ID

export const getApprovalByApplicationId = async (
  applicationId: string,
) => {
  const id = validateObjectId(
    applicationId,
    "application ID",
  );

  const document = await ApprovalModel.findOne({
    applicationId: id,
  }).exec();

  if (!document) {
    throw new ApprovalServiceError(
      "APPROVAL_NOT_FOUND",
      "Approval record not found",
      404,
    );
  }

  return document;
};

// 12. Retrieve paginated approval records

export const getAllApprovals = async (
  query: ApprovalQuery,
) => {
  const validation =
    approvalQuerySchema.safeParse(query);

  if (!validation.success) {
    throw new ApprovalServiceError(
      "INVALID_PAGINATION",
      "Invalid pagination parameters",
      400,
    );
  }

  const { page, limit, status } = validation.data;

  const filter = status ? { status } : {};

  const [data, total] = await Promise.all([
    ApprovalModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .exec(),

    ApprovalModel.countDocuments(filter).exec(),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
    },
  };
};

// 13. Export service functions

export const approvalService = {
  createApproval,
  startApprovalReview,
  updateApprovalDecision,
  getApprovalById,
  getApprovalByApplicationId,
  getAllApprovals,
};