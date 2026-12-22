import { apiRequest, apiDownloadBlob } from "./api.client.js";
import type {
  CreateLoanApplicationPayload,
  DocumentType,
  LoanApplication,
  LoanDocument,
} from "../models/loan-application.model.js";

export const loanApplicationController = {
  create: async (
    payload: CreateLoanApplicationPayload
  ): Promise<LoanApplication> => {
    const res = await apiRequest<LoanApplication>("/loan-applications", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  list: async (params?: { page?: number; limit?: number; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.status) query.set("status", params.status);

    const suffix = query.toString() ? `?${query.toString()}` : "";
    const res = await apiRequest<{
      applications: LoanApplication[];
      pagination: { currentPage: number; totalPages: number; totalRecords: number };
    }>(`/loan-applications${suffix}`);
    return res.data;
  },

  getById: async (applicationId: string): Promise<LoanApplication> => {
    const res = await apiRequest<LoanApplication>(
      `/loan-applications/${applicationId}`
    );
    return res.data;
  },

  updateDraft: async (
    applicationId: string,
    payload: Partial<CreateLoanApplicationPayload>
  ): Promise<LoanApplication> => {
    const res = await apiRequest<LoanApplication>(
      `/loan-applications/${applicationId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  submit: async (applicationId: string): Promise<LoanApplication> => {
    const res = await apiRequest<LoanApplication>(
      `/loan-applications/${applicationId}/submit`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    );
    return res.data;
  },

  assignOfficer: async (applicationId: string, loanOfficerId: string) => {
    const res = await apiRequest<LoanApplication>(
      `/admin/loan-applications/${applicationId}/assign`,
      {
        method: "PATCH",
        body: JSON.stringify({ loanOfficerId }),
      }
    );
    return res.data;
  },

  officerReview: async (
    applicationId: string,
    decision: "UNDER_REVIEW" | "MORE_INFO_REQUIRED" | "REJECTED",
    remarks?: string
  ) => {
    const res = await apiRequest<LoanApplication>(
      `/loan-applications/${applicationId}/review`,
      {
        method: "PATCH",
        body: JSON.stringify({ decision, remarks }),
      }
    );
    return res.data;
  },
};

export const documentController = {
  upload: async (
    applicationId: string,
    file: File,
    documentType: DocumentType
  ): Promise<LoanDocument> => {
    const formData = new FormData();
    formData.append("document", file);
    formData.append("documentType", documentType);

    const res = await apiRequest<LoanDocument>(
      `/loan-applications/${applicationId}/documents`,
      {
        method: "POST",
        body: formData,
      }
    );
    return res.data;
  },

  listByApplication: async (applicationId: string): Promise<LoanDocument[]> => {
    const res = await apiRequest<{ documents: LoanDocument[] } | LoanDocument[]>(
      `/loan-applications/${applicationId}/documents`
    );
    return Array.isArray(res.data) ? res.data : res.data.documents ?? [];
  },

  verify: (documentId: string, remarks?: string) =>
    apiRequest<LoanDocument>(`/admin/documents/${documentId}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ remarks }),
    }),

  reject: (documentId: string, rejectionReason: string) =>
    apiRequest<LoanDocument>(`/admin/documents/${documentId}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ rejectionReason }),
    }),

  download: (documentId: string) =>
    apiDownloadBlob(`/documents/${documentId}/download`),
};
