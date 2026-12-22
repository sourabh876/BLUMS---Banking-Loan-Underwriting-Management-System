import {
  ApprovalStatus,
  type ApprovalDecisionInput,
  type ApprovalHistory,
} from "@blums/shared";

const STATUS_TRANSITIONS: Record<
  ApprovalStatus,
  readonly ApprovalStatus[]
> = {
  [ApprovalStatus.PENDING]: [
    ApprovalStatus.UNDER_REVIEW,
  ],

  [ApprovalStatus.UNDER_REVIEW]: [
    ApprovalStatus.APPROVED,
    ApprovalStatus.REJECTED,
    ApprovalStatus.ON_HOLD,
  ],

  [ApprovalStatus.ON_HOLD]: [
    ApprovalStatus.UNDER_REVIEW,
  ],

  [ApprovalStatus.APPROVED]: [],
  [ApprovalStatus.REJECTED]: [],
};

export function isFinalStatus(
  status: ApprovalStatus,
): boolean {
  return (
    status === ApprovalStatus.APPROVED ||
    status === ApprovalStatus.REJECTED
  );
}

export function canTransition(
  currentStatus: ApprovalStatus,
  nextStatus: ApprovalStatus,
): boolean {
  return (
    STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus) ??
    false
  );
}

export function validateTransition(
  currentStatus: ApprovalStatus,
  nextStatus: ApprovalStatus,
): void {
  if (!canTransition(currentStatus, nextStatus)) {
    throw new Error(
      `Invalid approval transition: ${currentStatus} -> ${nextStatus}`,
    );
  }
}

export function createApprovalHistory(
  previousStatus: ApprovalStatus,
  newStatus: ApprovalStatus,
  performedBy: string,
  remarks?: string,
): ApprovalHistory {
  validateTransition(previousStatus, newStatus);

  if (!performedBy.trim()) {
    throw new Error("Performed by is required");
  }

  const normalizedRemarks = remarks?.trim();

  return {
    previousStatus,
    newStatus,
    performedBy: performedBy.trim(),
    ...(normalizedRemarks
      ? { remarks: normalizedRemarks }
      : {}),
    performedAt: new Date(),
  };
}

export function processApprovalDecision(
  currentStatus: ApprovalStatus,
  input: ApprovalDecisionInput,
  performedBy: string,
): ApprovalHistory {
  const { decision, remarks } = input;

  if (
    decision !== ApprovalStatus.APPROVED &&
    decision !== ApprovalStatus.REJECTED &&
    decision !== ApprovalStatus.ON_HOLD
  ) {
    throw new Error("Invalid approval decision");
  }

  if (
    decision !== ApprovalStatus.APPROVED &&
    !remarks?.trim()
  ) {
    throw new Error(
      "Remarks are required for rejection or hold",
    );
  }

  return createApprovalHistory(
    currentStatus,
    decision,
    performedBy,
    remarks,
  );
}