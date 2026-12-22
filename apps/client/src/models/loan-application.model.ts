import type { LoanCategory } from "./loan-product.model.js";

export type LoanApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "MORE_INFO_REQUIRED"
  | "ASSESSMENT_IN_PROGRESS"
  | "ASSESSMENT_COMPLETED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "WITHDRAWN";

export interface LoanApplication {
  _id: string;
  applicationNumber: string;
  applicantId: string | { _id: string; firstName: string; lastName: string; email: string };
  loanProductId: string;
  assignedTo?: string | { _id: string; firstName: string; lastName: string; email: string } | null;
  requestedAmount: number;
  loanTenureMonths: number;
  purpose: string;
  status: LoanApplicationStatus;
  productSnapshot?: {
    name: string;
    code: string;
    category: LoanCategory;
    minAmount: number;
    maxAmount: number;
    minTenureMonths: number;
    maxTenureMonths: number;
    minInterestRate: number;
    maxInterestRate: number;
  };
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLoanApplicationPayload {
  loanProductId: string;
  requestedAmount: number;
  loanTenureMonths: number;
  purpose: string;
}

export type DocumentType =
  | "IDENTITY_PROOF"
  | "ADDRESS_PROOF"
  | "INCOME_PROOF"
  | "BANK_STATEMENT"
  | "EMPLOYMENT_PROOF"
  | "OTHER";

export type DocumentVerificationStatus =
  | "PENDING"
  | "VERIFIED"
  | "REJECTED"
  | "RESUBMISSION_REQUIRED";

export interface LoanDocument {
  _id: string;
  applicationId: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: DocumentVerificationStatus;
  rejectionReason?: string | null;
  createdAt: string;
}
