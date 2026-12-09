
export const LOAN_APPLICATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "MORE_INFO_REQUIRED",
  "ASSESSMENT_IN_PROGRESS",
  "ASSESSMENT_COMPLETED",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "WITHDRAWN",
] as const;

export type LoanApplicationStatus =
  (typeof LOAN_APPLICATION_STATUSES)[number];

export interface LoanApplicationSummary {
  id: string;
  applicationNumber: string;
  applicantId: string;
  loanProductId: string;
  requestedAmount: number;
  loanTenureMonths: number;
  status: LoanApplicationStatus;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
