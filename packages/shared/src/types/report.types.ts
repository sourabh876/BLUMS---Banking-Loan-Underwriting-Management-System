import type {
  ReportType,
  ReportFormat,
} from "../enums/report-type.enum.js";

import type {
  ApprovalStatus,
} from "../enums/approval-status.enum.js";

import type {
  RiskGrade,
} from "../enums/risk-grade.enum.js";

// Report generation input
export interface ReportInput {
  reportType: ReportType;
  applicationId?: string;
  format?: ReportFormat;
  filters?: ReportFilters;
}

// Report filters
export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  approvalStatus?: ApprovalStatus;
  riskGrade?: RiskGrade;
  loanType?: string;
}

// Report pagination
export interface ReportQuery extends ReportFilters {
  page?: number;
  limit?: number;
  reportType?: ReportType;
}

// Loan summary statistics
export interface LoanSummary {
  totalApplications: number;
  approvedApplications: number;
  rejectedApplications: number;
  pendingApplications: number;
  underReviewApplications: number;
  onHoldApplications: number;
  totalRequestedAmount: number;
  totalApprovedAmount: number | null;
  approvalRate: number;
}

// Generated report
export interface LoanReport<T = unknown> {
  reportId: string;
  reportType: ReportType;
  applicationId?: string;
  generatedBy: string;
  generatedAt: string;
  filters?: ReportFilters;
  data: T;
}

// Report export response
export interface ReportExport {
  fileName: string;
  contentType: string;
  format: ReportFormat;
  content: string | Uint8Array;
}
