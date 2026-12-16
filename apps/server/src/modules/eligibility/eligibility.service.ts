
/**
 * BLUMS - Eligibility Service
 * Part B: Decision & Analytics
 *
 * Responsibilities:
 * - Retrieve financial assessment
 * - Retrieve trusted application and policy data
 * - Calculate loan eligibility
 * - Store eligibility calculation history
 * - Retrieve, filter and paginate results
 */

import { Types } from "mongoose";

import type {
  QueryFilter,
  HydratedDocument,
} from "mongoose";

import {
  eligibilityInputSchema,
} from "@blums/shared";

import type {
  Eligibility,
  EligibilityInput,
  EligibilityPolicy,
  LoanEligibilityRequest,
} from "@blums/shared";

import { LoanApplication } from "../loan-applications/loan-application.model.js";
import {
  FinancialAssessmentModel,
} from "../assessment/assessment.model.js";

import {
  calculateEligibility,
} from "./eligibility.calculator.js";

import {
  EligibilityModel,
  type EligibilityDocument,
} from "./eligibility.model.js";

import type {
  CalculateEligibilityBody,
  EligibilityQuery,
  EligibilityHistoryQuery,
} from "./eligibility.validation.js";


// ==================================================
// 1. Service error codes
// ==================================================

export type EligibilityErrorCode =
  | "INVALID_APPLICATION_ID"
  | "INVALID_ELIGIBILITY_ID"
  | "INVALID_ANALYST_ID"
  | "APPLICATION_NOT_FOUND"
  | "ASSESSMENT_NOT_FOUND"
  | "ASSESSMENT_NOT_READY"
  | "ASSESSMENT_REQUIRES_REVIEW"
  | "ELIGIBILITY_NOT_FOUND"
  | "POLICY_NOT_FOUND"
  | "INVALID_ELIGIBILITY_DATA"
  | "ELIGIBILITY_DEPENDENCY_UNAVAILABLE";

// ==================================================
// 2. Custom service error
// ==================================================

export class EligibilityServiceError extends Error {
  public readonly status: number;

  constructor(
    public readonly code: EligibilityErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = "EligibilityServiceError";

    // Compatible with existing error middleware.
    this.status = statusCode;
  }
}

// ==================================================
// 3. Trusted application data provider
// ==================================================

export interface EligibilityApplicationData {
  applicationId: string;
  loan: LoanEligibilityRequest;
  policy: EligibilityPolicy;
}

export interface EligibilityDependencies {
  getApplicationById: (
    applicationId: string,
  ) => Promise<EligibilityApplicationData | null>;
}

const defaultEligibilityDependencies: EligibilityDependencies = {
  getApplicationById: async (applicationId) => {
    const application = await LoanApplication.findOne({
      _id: applicationId,
      status: { $ne: "DRAFT" },
    })
      .select("_id requestedAmount loanTenureMonths productSnapshot")
      .lean();

    if (!application?.productSnapshot) {
      return null;
    }

    const product = application.productSnapshot;

    return {
      applicationId: String(application._id),
      loan: {
        loanType: product.category,
        requestedAmount: application.requestedAmount,
        annualInterestRate: product.maxInterestRate,
        tenureMonths: application.loanTenureMonths,
      },
      policy: {
        minLoanAmount: product.minAmount,
        maxLoanAmount: product.maxAmount,
        minTenureMonths: product.minTenureMonths,
        maxTenureMonths: product.maxTenureMonths,
      },
    };
  },
};

// ==================================================
// 4. Pagination response types
// ==================================================

export interface EligibilityPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedEligibilityResponse {
  data: Eligibility[];
  pagination: EligibilityPagination;
}

// ==================================================
// 5. Validate MongoDB identifiers
// ==================================================

const validateObjectId = (
  value: string,
  code: EligibilityErrorCode,
  field: string,
): string => {
  const normalizedValue = value.trim();

  if (!/^[a-fA-F0-9]{24}$/.test(normalizedValue)) {
    throw new EligibilityServiceError(
      code,
      `Invalid ${field}`,
      400,
    );
  }

  return new Types.ObjectId(
    normalizedValue,
  ).toHexString();
};

// ==================================================
// 6. Convert MongoDB document to API response
// ==================================================

const toEligibilityResponse = (
  document: HydratedDocument<EligibilityDocument>,
): Eligibility => {
  const record = document.toObject();

  return {
    id: document._id.toString(),

    applicationId:
      record.applicationId.toString(),

    financialAssessmentId:
      record.financialAssessmentId.toString(),

    applicant: record.applicant,

    loan: record.loan,

    financials: record.financials,

    policy: record.policy,

    status: record.status,

    metrics: record.metrics,

    reasons: record.reasons,

    ...(record.remarks !== undefined
      ? { remarks: record.remarks }
      : {}),

    calculatedBy:
      record.calculatedBy.toString(),

    calculatedAt:
      record.calculatedAt.toISOString(),

    createdAt:
      record.createdAt.toISOString(),

    updatedAt:
      record.updatedAt.toISOString(),
  };
};

// ==================================================
// 7. Create pagination metadata
// ==================================================

const createPagination = (
  page: number,
  limit: number,
  total: number,
): EligibilityPagination => {
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,

    hasNextPage: page < totalPages,

    hasPreviousPage:
      totalPages > 0 && page > 1,
  };
};

// ==================================================
// 8. Create and save eligibility calculation
// ==================================================

export const createEligibility = async (
  input: CalculateEligibilityBody,
  calculatedBy: string,
  dependencies: EligibilityDependencies = defaultEligibilityDependencies,
): Promise<Eligibility> => {
  const applicationId = validateObjectId(
    input.applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const analystId = validateObjectId(
    calculatedBy,
    "INVALID_ANALYST_ID",
    "analyst ID",
  );

  if (
    !dependencies ||
    typeof dependencies.getApplicationById !== "function"
  ) {
    throw new EligibilityServiceError(
      "ELIGIBILITY_DEPENDENCY_UNAVAILABLE",
      "Eligibility application provider is unavailable",
      503,
    );
  }

  // Retrieve application and assessment in parallel.
  const [application, assessment] =
    await Promise.all([
      dependencies.getApplicationById(
        applicationId,
      ),

      FinancialAssessmentModel.findOne({
        applicationId,
      }).exec(),
    ]);

  // Verify application exists.
  if (!application) {
    throw new EligibilityServiceError(
      "APPLICATION_NOT_FOUND",
      "Loan application not found",
      404,
    );
  }

  // Prevent mismatched application records.
  if (
    application.applicationId.toLowerCase() !==
    applicationId
  ) {
    throw new EligibilityServiceError(
      "INVALID_ELIGIBILITY_DATA",
      "Application data does not match the requested application",
      422,
    );
  }

  // Verify assessment exists.
  if (!assessment) {
    throw new EligibilityServiceError(
      "ASSESSMENT_NOT_FOUND",
      "Financial assessment must be completed before eligibility calculation",
      404,
    );
  }

  // Prevent calculation using unfinished assessments.
  if (
    assessment.status === "PENDING" ||
    assessment.status === "IN_PROGRESS"
  ) {
    throw new EligibilityServiceError(
      "ASSESSMENT_NOT_READY",
      "Financial assessment is not completed",
      409,
    );
  }

  // Require review before proceeding.
  if (assessment.status === "REQUIRES_REVIEW") {
    throw new EligibilityServiceError(
      "ASSESSMENT_REQUIRES_REVIEW",
      "Financial assessment requires review before eligibility calculation",
      409,
    );
  }

  // Retrieve loan product limits from the application.
  const policy = application.policy;

  if (!policy) {
    throw new EligibilityServiceError(
      "POLICY_NOT_FOUND",
      "Loan product limits are unavailable",
      422,
    );
  }

  // Prepare calculator input.
  const eligibilityInput: EligibilityInput = {
    applicationId,

    applicant: {
      employmentDurationMonths:
        assessment.income.employmentDurationMonths,
    },

    loan: {
      loanType: application.loan.loanType,

      requestedAmount:
        application.loan.requestedAmount,

      annualInterestRate:
        application.loan.annualInterestRate,

      tenureMonths:
        application.loan.tenureMonths,
    },

    financials: {
      totalMonthlyIncome:
        assessment.metrics.totalMonthlyIncome,

      totalMonthlyExpenses:
        assessment.metrics.totalMonthlyExpenses,

      // Existing debt only.
      // Do not include proposed EMI again.
      totalMonthlyDebtPayments:
        assessment.metrics
          .totalMonthlyDebtPayments,
    },

    policy,
  };

  // Validate trusted data before calculation.
  const validation =
    eligibilityInputSchema.safeParse(
      eligibilityInput,
    );

  if (!validation.success) {
    throw new EligibilityServiceError(
      "INVALID_ELIGIBILITY_DATA",
      "Application, assessment or policy data is invalid",
      422,
    );
  }

  // Calculate eligibility on the server.
  const result = calculateEligibility(
    validation.data,
  );

  // Preserve every calculation as a new record.
  const document = await EligibilityModel.create({
    ...validation.data,

    ...result,

    applicationId:
      new Types.ObjectId(applicationId),

    financialAssessmentId:
      assessment._id,

    calculatedBy:
      new Types.ObjectId(analystId),

    calculatedAt: new Date(),
  });

  return toEligibilityResponse(document);
};

// ==================================================
// 9. Retrieve eligibility by record ID
// ==================================================

export const getEligibilityById = async (
  eligibilityId: string,
): Promise<Eligibility> => {
  const normalizedId = validateObjectId(
    eligibilityId,
    "INVALID_ELIGIBILITY_ID",
    "eligibility ID",
  );

  const document =
    await EligibilityModel.findById(
      normalizedId,
    ).exec();

  if (!document) {
    throw new EligibilityServiceError(
      "ELIGIBILITY_NOT_FOUND",
      "Eligibility record not found",
      404,
    );
  }

  return toEligibilityResponse(document);
};

// ==================================================
// 10. Retrieve latest eligibility by application
// ==================================================

export const getLatestEligibility = async (
  applicationId: string,
): Promise<Eligibility> => {
  const normalizedId = validateObjectId(
    applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const document =
    await EligibilityModel.findOne({
      applicationId:
        new Types.ObjectId(normalizedId),
    })
      .sort({
        calculatedAt: -1,
        _id: -1,
      })
      .exec();

  if (!document) {
    throw new EligibilityServiceError(
      "ELIGIBILITY_NOT_FOUND",
      "Eligibility calculation not found for this application",
      404,
    );
  }

  return toEligibilityResponse(document);
};

// ==================================================
// 11. Reusable paginated database query
// ==================================================

const findPaginatedEligibilities = async (
  filter: QueryFilter<EligibilityDocument>,
  page: number,
  limit: number,
  sortBy: EligibilityQuery["sortBy"],
  sortOrder: EligibilityQuery["sortOrder"],
): Promise<PaginatedEligibilityResponse> => {
  const skip = (page - 1) * limit;

  const direction: 1 | -1 =
    sortOrder === "asc" ? 1 : -1;

  const [documents, total] =
    await Promise.all([
      EligibilityModel.find(filter)
        .sort({
          [sortBy]: direction,
          _id: direction,
        })
        .skip(skip)
        .limit(limit)
        .exec(),

      EligibilityModel.countDocuments(
        filter,
      ).exec(),
    ]);

  return {
    data: documents.map(
      toEligibilityResponse,
    ),

    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};

// ==================================================
// 12. Retrieve application eligibility history
// ==================================================

export const getEligibilityHistory = async (
  applicationId: string,
  query: EligibilityHistoryQuery,
): Promise<PaginatedEligibilityResponse> => {
  const normalizedId = validateObjectId(
    applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  return findPaginatedEligibilities(
    {
      applicationId:
        new Types.ObjectId(normalizedId),
    },
    query.page,
    query.limit,
    "calculatedAt",
    "desc",
  );
};

// ==================================================
// 13. Retrieve all eligibility records
// ==================================================

export const getAllEligibilities = async (
  query: EligibilityQuery,
): Promise<PaginatedEligibilityResponse> => {
  const filter: QueryFilter<EligibilityDocument> = {};

  if (query.applicationId) {
    filter.applicationId =
      new Types.ObjectId(query.applicationId);
  }

  if (query.financialAssessmentId) {
    filter.financialAssessmentId =
      new Types.ObjectId(
        query.financialAssessmentId,
      );
  }

  if (query.calculatedBy) {
    filter.calculatedBy =
      new Types.ObjectId(query.calculatedBy);
  }

  if (query.status) {
    filter.status = query.status;
  }

  return findPaginatedEligibilities(
    filter,
    query.page,
    query.limit,
    query.sortBy,
    query.sortOrder,
  );
};

// ==================================================
// 14. Check whether eligibility exists
// ==================================================

export const eligibilityExists = async (
  applicationId: string,
): Promise<boolean> => {
  const normalizedId = validateObjectId(
    applicationId,
    "INVALID_APPLICATION_ID",
    "application ID",
  );

  const document =
    await EligibilityModel.exists({
      applicationId:
        new Types.ObjectId(normalizedId),
    }).exec();

  return document !== null;
};

// ==================================================
// 15. Export service functions
// ==================================================

export const eligibilityService = {
  createEligibility,
  getEligibilityById,
  getLatestEligibility,
  getEligibilityHistory,
  getAllEligibilities,
  eligibilityExists,
};
