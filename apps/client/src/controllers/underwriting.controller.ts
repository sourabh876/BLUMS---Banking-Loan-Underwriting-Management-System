import { apiRequest, apiDownloadBlob } from "./api.client.js";
import type {
  ApprovalRecord,
  EligibilityRecord,
  FinancialAssessmentInput,
  FinancialAssessmentRecord,
  ReportRecord,
  RiskRecord,
} from "../models/underwriting.model.js";

export const underwritingController = {
  // Assessment
  saveAssessment: async (
    applicationId: string,
    payload: FinancialAssessmentInput
  ): Promise<FinancialAssessmentRecord> => {
    const res = await apiRequest<FinancialAssessmentRecord>(
      `/assessment/${applicationId}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  getAssessment: async (
    applicationId: string
  ): Promise<FinancialAssessmentRecord> => {
    const res = await apiRequest<FinancialAssessmentRecord>(
      `/assessment/${applicationId}`
    );
    return res.data;
  },

  // Eligibility
  calculateEligibility: async (
    applicationId: string,
    remarks?: string
  ): Promise<EligibilityRecord> => {
    const res = await apiRequest<EligibilityRecord>("/eligibility/calculate", {
      method: "POST",
      body: JSON.stringify({ applicationId, ...(remarks ? { remarks } : {}) }),
    });
    return res.data;
  },

  getLatestEligibility: async (
    applicationId: string
  ): Promise<EligibilityRecord> => {
    const res = await apiRequest<EligibilityRecord>(
      `/eligibility/application/${applicationId}/latest`
    );
    return res.data;
  },

  // Risk
  calculateRisk: async (applicationId: string): Promise<RiskRecord> => {
    const res = await apiRequest<RiskRecord>("/risk/calculate", {
      method: "POST",
      body: JSON.stringify({ applicationId }),
    });
    return res.data;
  },

  getRiskByApplication: async (applicationId: string): Promise<RiskRecord> => {
    const res = await apiRequest<RiskRecord>(
      `/risk/application/${applicationId}`
    );
    return res.data;
  },

  // Approval
  initiateApproval: async (applicationId: string): Promise<ApprovalRecord> => {
    const res = await apiRequest<ApprovalRecord>("/approval", {
      method: "POST",
      body: JSON.stringify({ applicationId }),
    });
    return res.data;
  },

  getApprovalByApplication: async (
    applicationId: string
  ): Promise<ApprovalRecord> => {
    const res = await apiRequest<ApprovalRecord>(
      `/approval/application/${applicationId}`
    );
    return res.data;
  },

  startReview: async (
    approvalId: string,
    remarks?: string
  ): Promise<ApprovalRecord> => {
    const res = await apiRequest<ApprovalRecord>(
      `/approval/${approvalId}/review`,
      {
        method: "PATCH",
        body: JSON.stringify(remarks ? { remarks } : {}),
      }
    );
    return res.data;
  },

  submitDecision: async (
    approvalId: string,
    status: "APPROVED" | "REJECTED" | "ON_HOLD",
    remarks?: string
  ): Promise<ApprovalRecord> => {
    const res = await apiRequest<ApprovalRecord>(
      `/approval/${approvalId}/decision`,
      {
        method: "PATCH",
        body: JSON.stringify({ status, ...(remarks ? { remarks } : {}) }),
      }
    );
    return res.data;
  },

  // Reports
  generateReport: async (
    reportType:
      | "LOAN_APPLICATION"
      | "FINANCIAL_ASSESSMENT"
      | "ELIGIBILITY"
      | "APPROVAL"
      | "LOAN_SUMMARY",
    applicationId?: string
  ): Promise<ReportRecord> => {
    const res = await apiRequest<ReportRecord>("/reports", {
      method: "POST",
      body: JSON.stringify({
        reportType,
        ...(applicationId ? { applicationId } : {}),
      }),
    });
    return res.data;
  },

  listReports: async (): Promise<ReportRecord[]> => {
    const res = await apiRequest<ReportRecord[]>("/reports");
    return res.data;
  },

  exportReport: (reportId: string, format: "JSON" | "CSV" | "PDF") =>
    apiDownloadBlob(`/reports/${reportId}/export?format=${format}`),
};
