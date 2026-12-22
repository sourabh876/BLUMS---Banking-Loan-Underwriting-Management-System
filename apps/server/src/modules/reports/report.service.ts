import {
  ReportType,
  reportInputSchema,
  reportQuerySchema,
  type ReportFilters,
  type LoanSummary,
} from "@blums/shared";

import { ReportModel } from "./report.model.js";

import {
  getAssessmentByApplicationId,
} from "../assessment/assessment.service.js";

import {
  getLatestEligibility,
} from "../eligibility/eligibility.service.js";

import {
  getRiskByApplicationId,
} from "../risk/risk.service.js";

import {
  getApprovalByApplicationId,
} from "../approval/approval.service.js";

import { ApprovalStatus } from "@blums/shared";

import { LoanApplication } from "../loan-applications/loan-application.model.js";

import { ApprovalModel } from "../approval/approval.model.js";

import { RiskModel } from "../risk/risk.model.js";


// 1. Report service error
export class ReportServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = "ReportServiceError";
  }
}

// 2. External module dependencies
export interface ReportDependencies {
  getApplicationById: (
    applicationId: string,
  ) => Promise<unknown>;

  getLoanSummary: (
    filters?: ReportFilters,
  ) => Promise<LoanSummary>;
}

const defaultReportDependencies: ReportDependencies = {
  getApplicationById: async (applicationId) =>
    LoanApplication.findOne({
      _id: applicationId,
      status: { $ne: "DRAFT" },
    })
      .select(
        "_id applicationNumber requestedAmount loanTenureMonths status productSnapshot createdAt updatedAt",
      )
      .lean(),
  getLoanSummary: (filters) => getLoanSummary(filters),
};

// 3. Validate MongoDB ObjectId
const validateObjectId = (id: string): void => {
  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new ReportServiceError(
      "INVALID_ID",
      "Invalid MongoDB ObjectId",
      400,
    );
  }
};

// 4. Verify required record
const requireRecord = <T>(
  record: T,
  message: string,
): NonNullable<T> => {
  if (record === null || record === undefined) {
    throw new ReportServiceError(
      "REPORT_DATA_NOT_FOUND",
      message,
      404,
    );
  }

  return record;
};

// 5. Generate report data
const generateReportData = async (
  reportType: ReportType,
  applicationId: string | undefined,
  filters: ReportFilters | undefined,
  dependencies: ReportDependencies,
): Promise<unknown> => {
  if (reportType === ReportType.LOAN_SUMMARY) {
    return dependencies.getLoanSummary(filters);
  }

  if (!applicationId) {
    throw new ReportServiceError(
      "APPLICATION_ID_REQUIRED",
      "Application ID is required",
      400,
    );
  }

  validateObjectId(applicationId);

  const application = requireRecord(
    await dependencies.getApplicationById(applicationId),
    "Loan application not found",
  );

  switch (reportType) {
    case ReportType.LOAN_APPLICATION:
      return application;

    case ReportType.FINANCIAL_ASSESSMENT:
      return requireRecord(
        await getAssessmentByApplicationId(applicationId),
        "Financial assessment not found",
      );

    case ReportType.ELIGIBILITY:
      return requireRecord(
        await getLatestEligibility(applicationId),
        "Eligibility record not found",
      );

    case ReportType.RISK_EVALUATION:
      return requireRecord(
        await getRiskByApplicationId(applicationId),
        "Risk evaluation not found",
      );

    case ReportType.APPROVAL: {
      const [approval, risk] = await Promise.all([
        getApprovalByApplicationId(applicationId),
        getRiskByApplicationId(applicationId),
      ]);

      return {
        approval: requireRecord(
          approval,
          "Approval record not found",
        ),
        risk: requireRecord(
          risk,
          "Risk evaluation not found",
        ),
      };
    }

    default:
      throw new ReportServiceError(
        "INVALID_REPORT_TYPE",
        "Unsupported report type",
        400,
      );
  }
};

// 6. Generate and save report
export const generateReport = async (
  input: unknown,
  generatedBy: string,
  dependencies: ReportDependencies = defaultReportDependencies,
) => {
  const parsed = reportInputSchema.parse(input);

  if (!generatedBy?.trim()) {
    throw new ReportServiceError(
      "INVALID_USER",
      "Report generator is required",
      400,
    );
  }

  if (
    !dependencies ||
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getLoanSummary !== "function"
  ) {
    throw new ReportServiceError(
      "REPORT_DEPENDENCY_UNAVAILABLE",
      "Report dependencies are unavailable",
      503,
    );
  }

  if (
    parsed.reportType !== ReportType.LOAN_SUMMARY &&
    parsed.filters &&
    Object.keys(parsed.filters).length > 0
  ) {
    throw new ReportServiceError(
      "INVALID_REPORT_FILTERS",
      "Filters are supported only for summary reports",
      400,
    );
  }

  const data = requireRecord(
    await generateReportData(
      parsed.reportType,
      parsed.applicationId,
      parsed.filters,
      dependencies,
    ),
    "Report data not found",
  );

  return ReportModel.create({
    reportType: parsed.reportType,
    applicationId: parsed.applicationId,
    generatedBy: generatedBy.trim(),
    generatedAt: new Date(),
    filters: parsed.filters,
    data,
  });
};

// 7. Get report by ID
export const getReportById = async (
  reportId: string,
) => {
  validateObjectId(reportId);

  return requireRecord(
    await ReportModel.findById(reportId).lean(),
    "Report not found",
  );
};

// 8. Get reports by application ID
export const getReportsByApplicationId = async (
  applicationId: string,
) => {
  validateObjectId(applicationId);

  return ReportModel.find({ applicationId })
    .sort({ generatedAt: -1 })
    .limit(100)
    .lean();
};

// 9. Get all reports with pagination
export const getAllReports = async (
  input: unknown = {},
) => {
  const query = reportQuerySchema.parse(input);

  const { page, limit } = query;

  const filter: Record<string, unknown> = {};

  if (query.reportType) {
    filter.reportType = query.reportType;
  }

  if (query.approvalStatus) {
    filter["filters.approvalStatus"] =
      query.approvalStatus;
  }

  if (query.riskGrade) {
    filter["filters.riskGrade"] = query.riskGrade;
  }

  if (query.loanType) {
    filter["filters.loanType"] = query.loanType;
  }

  if (query.startDate || query.endDate) {
    const dateFilter: Record<string, Date> = {};

    if (query.startDate) {
      dateFilter.$gte = new Date(query.startDate);
    }

    if (query.endDate) {
      const endDate = new Date(query.endDate);

      endDate.setUTCDate(endDate.getUTCDate() + 1);

      dateFilter.$lt = endDate;
    }

    filter.generatedAt = dateFilter;
  }

  const [reports, total] = await Promise.all([
    ReportModel.find(filter)
      .sort({ generatedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    ReportModel.countDocuments(filter),
  ]);

  return {
    reports,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Loan summary provider using existing database records

export const getLoanSummary = async (
  filters?: ReportFilters,
): Promise<LoanSummary> => {
  const applicationFilter: Record<string, unknown> = {
    status: { $ne: "DRAFT" },
  };

  // Filter by application creation date

  if (filters?.startDate || filters?.endDate) {
    const dateFilter: Record<string, Date> = {};

    if (filters.startDate) {
      dateFilter.$gte = new Date(filters.startDate);
    }

    if (filters.endDate) {
      const endDate = new Date(filters.endDate);

      endDate.setUTCDate(endDate.getUTCDate() + 1);

      dateFilter.$lt = endDate;
    }

    applicationFilter.createdAt = dateFilter;
  }

  // Filter by loan category

  if (filters?.loanType) {
    applicationFilter["productSnapshot.category"] =
      filters.loanType;
  }

  // Retrieve actual database records

  const [applications, approvals, risks] =
    await Promise.all([
      LoanApplication.find(applicationFilter)
        .select("_id requestedAmount")
        .lean(),

      ApprovalModel.find()
        .select("applicationId status")
        .lean(),

      RiskModel.find()
        .select("applicationId riskGrade")
        .lean(),
    ]);

  // Create lookup maps

  const approvalMap = new Map(
    approvals.map((approval) => [
      String(approval.applicationId),
      approval.status,
    ]),
  );

  const riskMap = new Map(
    risks.map((risk) => [
      String(risk.applicationId),
      risk.riskGrade,
    ]),
  );

  // Initialize summary

  const summary: LoanSummary = {
    totalApplications: 0,
    approvedApplications: 0,
    rejectedApplications: 0,
    pendingApplications: 0,
    underReviewApplications: 0,
    onHoldApplications: 0,
    totalRequestedAmount: 0,
    totalApprovedAmount: 0,
    approvalRate: 0,
  };

  // Process applications

  for (const application of applications) {
    const applicationId = String(application._id);

    const status =
      approvalMap.get(applicationId) ??
      ApprovalStatus.PENDING;

    const riskGrade = riskMap.get(applicationId);

    // Apply approval status filter

    if (
      filters?.approvalStatus &&
      status !== filters.approvalStatus
    ) {
      continue;
    }

    // Apply risk grade filter

    if (
      filters?.riskGrade &&
      riskGrade !== filters.riskGrade
    ) {
      continue;
    }

    summary.totalApplications++;

    summary.totalRequestedAmount +=
      application.requestedAmount;

    switch (status) {
      case ApprovalStatus.APPROVED: {
        summary.approvedApplications++;

        // Confirmed approved amounts are unavailable.
        summary.totalApprovedAmount = null;

        break;
      }

      case ApprovalStatus.REJECTED:
        summary.rejectedApplications++;
        break;

      case ApprovalStatus.UNDER_REVIEW:
        summary.underReviewApplications++;
        break;

      case ApprovalStatus.ON_HOLD:
        summary.onHoldApplications++;
        break;

      case ApprovalStatus.PENDING:
        summary.pendingApplications++;
        break;
    }
  }

  // Calculate approval percentage

  summary.approvalRate =
    summary.totalApplications > 0
      ? Number(
        (
          (summary.approvedApplications /
            summary.totalApplications) *
          100
        ).toFixed(2),
      )
      : 0;

  // Round monetary values

  summary.totalRequestedAmount = Number(
    summary.totalRequestedAmount.toFixed(2),
  );

  return summary;
};

// 10. Export service functions
export const reportService = {
  generateReport,
  getReportById,
  getReportsByApplicationId,
  getAllReports,
  getLoanSummary,
};