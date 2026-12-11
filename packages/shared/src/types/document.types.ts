
export const DOCUMENT_TYPES = [
  "IDENTITY_PROOF",
  "ADDRESS_PROOF",
  "INCOME_PROOF",
  "BANK_STATEMENT",
  "EMPLOYMENT_PROOF",
  "OTHER",
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_VERIFICATION_STATUSES = [
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "RESUBMISSION_REQUIRED",
] as const;

export type DocumentVerificationStatus =
  (typeof DOCUMENT_VERIFICATION_STATUSES)[number];


export interface LoanDocumentSummary {
  id: string;
  applicationId: string;
  documentType: DocumentType;
  fileName: string;
  verificationStatus: DocumentVerificationStatus;
  uploadedAt: Date;
  verifiedAt?: Date;
  rejectionReason?: string;
}
