
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ApprovalStatus,
  approvalInputSchema,
  approvalDecisionSchema,
  approvalIdParamsSchema,
  approvalQuerySchema,
} from "@blums/shared";

import {
  isFinalStatus,
  canTransition,
  validateTransition,
  createApprovalHistory,
  processApprovalDecision,
} from "../../src/modules/approval/approval.workflow.js";

const STATUS = ApprovalStatus;

const APPLICATION_ID = "507f1f77bcf86cd799439011";
const USER_ID = "507f1f77bcf86cd799439012";

// 1. Approval Status Transitions

describe("Approval Workflow - Status Transitions", () => {
  const validTransitions = [
    [STATUS.PENDING, STATUS.UNDER_REVIEW],
    [STATUS.UNDER_REVIEW, STATUS.APPROVED],
    [STATUS.UNDER_REVIEW, STATUS.REJECTED],
    [STATUS.UNDER_REVIEW, STATUS.ON_HOLD],
    [STATUS.ON_HOLD, STATUS.UNDER_REVIEW],
  ] as const;

  for (const [from, to] of validTransitions) {
    it(`allows ${from} to ${to}`, () => {
      assert.equal(canTransition(from, to), true);
      assert.doesNotThrow(() => validateTransition(from, to));
    });
  }

  const invalidTransitions = [
    [STATUS.PENDING, STATUS.APPROVED],
    [STATUS.PENDING, STATUS.REJECTED],
    [STATUS.PENDING, STATUS.ON_HOLD],
    [STATUS.APPROVED, STATUS.UNDER_REVIEW],
    [STATUS.REJECTED, STATUS.UNDER_REVIEW],
    [STATUS.ON_HOLD, STATUS.APPROVED],
    [STATUS.UNDER_REVIEW, STATUS.PENDING],
    [STATUS.PENDING, STATUS.PENDING],
  ] as const;

  for (const [from, to] of invalidTransitions) {
    it(`rejects ${from} to ${to}`, () => {
      assert.equal(canTransition(from, to), false);
      assert.throws(() => validateTransition(from, to));
    });
  }
});

// 2. Final Approval Status

describe("Approval Workflow - Final Status", () => {
  it("identifies APPROVED as final", () => {
    assert.equal(isFinalStatus(STATUS.APPROVED), true);
  });

  it("identifies REJECTED as final", () => {
    assert.equal(isFinalStatus(STATUS.REJECTED), true);
  });

  for (const status of [
    STATUS.PENDING,
    STATUS.UNDER_REVIEW,
    STATUS.ON_HOLD,
  ]) {
    it(`identifies ${status} as non-final`, () => {
      assert.equal(isFinalStatus(status), false);
    });
  }

  for (const finalStatus of [
    STATUS.APPROVED,
    STATUS.REJECTED,
  ]) {
    it(`prevents changes after ${finalStatus}`, () => {
      for (const nextStatus of Object.values(STATUS)) {
        assert.equal(
          canTransition(finalStatus, nextStatus),
          false
        );
      }
    });
  }
});

// 3. Approval History

describe("Approval Workflow - History", () => {
  it("creates approval history correctly", () => {
    const history = createApprovalHistory(
      STATUS.PENDING,
      STATUS.UNDER_REVIEW,
      USER_ID,
      "Review started"
    );

    assert.equal(history.previousStatus, STATUS.PENDING);
    assert.equal(history.newStatus, STATUS.UNDER_REVIEW);
    assert.equal(history.performedBy, USER_ID);
    assert.equal(history.remarks, "Review started");
    assert.ok(history.performedAt instanceof Date);
  });

  it("trims unnecessary spaces in remarks", () => {
    const history = createApprovalHistory(
      STATUS.PENDING,
      STATUS.UNDER_REVIEW,
      USER_ID,
      "  Review started  "
    );

    assert.equal(history.remarks, "Review started");
  });

  it("rejects an empty performer ID", () => {
    assert.throws(() =>
      createApprovalHistory(
        STATUS.PENDING,
        STATUS.UNDER_REVIEW,
        ""
      )
    );
  });

  it("rejects history for invalid transitions", () => {
    assert.throws(() =>
      createApprovalHistory(
        STATUS.PENDING,
        STATUS.APPROVED,
        USER_ID
      )
    );
  });
});

// 4. Approval Decisions

describe("Approval Workflow - Decisions", () => {
  it("approves an application under review", () => {
    const history = processApprovalDecision(
      STATUS.UNDER_REVIEW,
      { decision: STATUS.APPROVED },
      USER_ID
    );

    assert.equal(history.newStatus, STATUS.APPROVED);
  });

  it("rejects an application with remarks", () => {
    const history = processApprovalDecision(
      STATUS.UNDER_REVIEW,
      {
        decision: STATUS.REJECTED,
        remarks: "Insufficient repayment capacity",
      },
      USER_ID
    );

    assert.equal(history.newStatus, STATUS.REJECTED);
  });

  it("places an application on hold", () => {
    const history = processApprovalDecision(
      STATUS.UNDER_REVIEW,
      {
        decision: STATUS.ON_HOLD,
        remarks: "Additional documents required",
      },
      USER_ID
    );

    assert.equal(history.newStatus, STATUS.ON_HOLD);
  });

  it("rejects a rejection without remarks", () => {
    assert.throws(() =>
      processApprovalDecision(
        STATUS.UNDER_REVIEW,
        { decision: STATUS.REJECTED },
        USER_ID
      )
    );
  });

  it("rejects an on-hold decision without remarks", () => {
    assert.throws(() =>
      processApprovalDecision(
        STATUS.UNDER_REVIEW,
        { decision: STATUS.ON_HOLD },
        USER_ID
      )
    );
  });

  it("prevents approval before review", () => {
    assert.throws(() =>
      processApprovalDecision(
        STATUS.PENDING,
        { decision: STATUS.APPROVED },
        USER_ID
      )
    );
  });

  it("prevents decisions on finalized approvals", () => {
    assert.throws(() =>
      processApprovalDecision(
        STATUS.APPROVED,
        {
          decision: STATUS.REJECTED,
          remarks: "Invalid status change",
        },
        USER_ID
      )
    );
  });
});

// 5. Approval Schema Validation

describe("Approval Workflow - Schema Validation", () => {
  it("accepts a valid application ID", () => {
    assert.equal(
      approvalInputSchema.safeParse({
        applicationId: APPLICATION_ID,
      }).success,
      true
    );
  });

  it("rejects an invalid application ID", () => {
    assert.equal(
      approvalInputSchema.safeParse({
        applicationId: "invalid-id",
      }).success,
      false
    );
  });

  it("rejects an empty application ID", () => {
    assert.equal(
      approvalInputSchema.safeParse({
        applicationId: "",
      }).success,
      false
    );
  });

  it("rejects client-supplied approval status", () => {
    assert.equal(
      approvalInputSchema.safeParse({
        applicationId: APPLICATION_ID,
        status: STATUS.APPROVED,
      }).success,
      false
    );
  });

  it("accepts approval without remarks", () => {
    assert.equal(
      approvalDecisionSchema.safeParse({
        decision: STATUS.APPROVED,
      }).success,
      true
    );
  });

  for (const decision of [
    STATUS.REJECTED,
    STATUS.ON_HOLD,
  ] as const) {
    it(`requires remarks for ${decision}`, () => {
      assert.equal(
        approvalDecisionSchema.safeParse({
          decision,
        }).success,
        false
      );
    });

    it(`accepts ${decision} with remarks`, () => {
      assert.equal(
        approvalDecisionSchema.safeParse({
          decision,
          remarks: "Valid reason",
        }).success,
        true
      );
    });
  }

  it("rejects whitespace-only rejection remarks", () => {
    assert.equal(
      approvalDecisionSchema.safeParse({
        decision: STATUS.REJECTED,
        remarks: "   ",
      }).success,
      false
    );
  });

  it("rejects invalid decisions", () => {
    assert.equal(
      approvalDecisionSchema.safeParse({
        decision: STATUS.PENDING,
      }).success,
      false
    );
  });

  it("rejects remarks exceeding 1000 characters", () => {
    assert.equal(
      approvalDecisionSchema.safeParse({
        decision: STATUS.APPROVED,
        remarks: "a".repeat(1001),
      }).success,
      false
    );
  });

  it("accepts a valid approval ID", () => {
    assert.equal(
      approvalIdParamsSchema.safeParse({
        id: APPLICATION_ID,
      }).success,
      true
    );
  });

  it("rejects an invalid approval ID", () => {
    assert.equal(
      approvalIdParamsSchema.safeParse({
        id: "123",
      }).success,
      false
    );
  });

  it("provides default pagination values", () => {
    const result = approvalQuerySchema.parse({});

    assert.equal(result.page, 1);
    assert.equal(result.limit, 10);
  });

  it("accepts a valid status filter", () => {
    assert.equal(
      approvalQuerySchema.safeParse({
        status: STATUS.APPROVED,
      }).success,
      true
    );
  });

  it("rejects invalid pagination", () => {
    assert.equal(
      approvalQuerySchema.safeParse({
        page: 0,
        limit: 101,
      }).success,
      false
    );
  });

  it("rejects an invalid status filter", () => {
    assert.equal(
      approvalQuerySchema.safeParse({
        status: "INVALID",
      }).success,
      false
    );
  });
});
