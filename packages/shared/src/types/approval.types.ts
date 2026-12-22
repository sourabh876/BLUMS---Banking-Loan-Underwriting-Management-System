import type { ApprovalStatus } from "../enums/approval-status.enum.js";

export type ApprovalDecision =
  | ApprovalStatus.APPROVED
  | ApprovalStatus.REJECTED
  | ApprovalStatus.ON_HOLD;

export interface ApprovalHistory {
  previousStatus: ApprovalStatus;
  newStatus: ApprovalStatus;
  performedBy: string;
  remarks?: string;
  performedAt: Date;
}

export interface ApprovalInput {
  applicationId: string;
}

export interface ApprovalDecisionInput {
  decision: ApprovalDecision;
  remarks?: string;
}

export interface ApprovalRecord {
  id: string;
  applicationId: string;

  assessmentId: string;
  eligibilityId: string;
  riskId: string;

  status: ApprovalStatus;

  initiatedBy: string;
  assignedTo?: string;
  decidedBy?: string;

  remarks?: string;
  decidedAt?: Date;

  history: ApprovalHistory[];

  createdAt: Date;
  updatedAt: Date;
}