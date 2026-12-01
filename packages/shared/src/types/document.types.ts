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

export interface LoanDocumentSummary {
  id: string;
  applicationId: string;
  documentType: DocumentType;
  fileName: string;
  verificationStatus: DocumentVerificationStatus;
  uploadedAt: Date;
}