import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  RiskGrade,
  riskEvaluationInputSchema,
  riskCalculationRequestSchema,
  riskIdParamsSchema,
  riskPaginationSchema,
  type RiskEvaluationInput,
} from "@blums/shared";

import {
  evaluateRisk,
} from "../../src/modules/risk/risk.scorecard.js";

const APPLICATION_ID = "507f1f77bcf86cd799439011";

// 1. Test fixture

const createInput = (): RiskEvaluationInput => ({
  applicationId: APPLICATION_ID,

  applicant: {
    employmentDurationMonths: 60,
  },

  financials: {
    totalMonthlyIncome: 80000,
    netWorth: 1500000,
  },

  financialAssessmentStatus: "COMPLETED",
  financialAssessmentFlags: [],

  eligibility: {
    projectedFOIR: 12.5,
    requestedEMI: 10000,
    residualIncomeAfterEMI: 45000,
  },

  eligibilityStatus: "ELIGIBLE",
});

// 2. Risk calculation tests

describe("Risk Evaluation - Calculation", () => {
  it("returns the correct application ID", () => {
    const result = evaluateRisk(createInput());

    assert.equal(result.applicationId, APPLICATION_ID);
  });

  it("returns an unclassified risk grade", () => {
    const result = evaluateRisk(createInput());

    assert.equal(result.riskGrade, RiskGrade.UNCLASSIFIED);
  });

  it("requires manual review", () => {
    const result = evaluateRisk(createInput());

    assert.equal(result.recommendation, "MANUAL_REVIEW");
  });

  it("does not generate unsupported risk scores", () => {
    const result = evaluateRisk(createInput());

    assert.deepEqual(result.scoreBreakdown, {
      creditScore: null,
      foirScore: null,
      employmentScore: null,
      repaymentCapacityScore: null,
      netWorthScore: null,
      totalScore: null,
    });
  });

  it("identifies unavailable credit score information", () => {
    const result = evaluateRisk(createInput());

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "CREDIT_SCORE_UNAVAILABLE",
      ),
    );
  });

  it("identifies unavailable risk grading rules", () => {
    const result = evaluateRisk(createInput());

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "RISK_POLICY_UNAVAILABLE",
      ),
    );
  });

  it("does not modify the original input", () => {
    const input = createInput();
    const original = structuredClone(input);

    evaluateRisk(input);

    assert.deepEqual(input, original);
  });
});

// 3. Financial risk indicator tests

describe("Risk Evaluation - Financial Indicators", () => {
  it("identifies zero monthly income", () => {
    const input = createInput();

    input.financials.totalMonthlyIncome = 0;

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "NO_MONTHLY_INCOME" &&
          reason.severity === "CRITICAL",
      ),
    );
  });

  it("identifies unavailable FOIR", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = null;

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) => reason.code === "FOIR_UNAVAILABLE",
      ),
    );
  });

  it("identifies insufficient repayment capacity", () => {
    const input = createInput();

    input.eligibility.residualIncomeAfterEMI = -5000;

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "INSUFFICIENT_RESIDUAL_INCOME" &&
          reason.severity === "CRITICAL",
      ),
    );
  });

  it("identifies zero residual income", () => {
    const input = createInput();

    input.eligibility.residualIncomeAfterEMI = 0;

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) => reason.code === "NO_RESIDUAL_INCOME",
      ),
    );
  });

  it("identifies negative net worth", () => {
    const input = createInput();

    input.financials.netWorth = -100000;

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) => reason.code === "NEGATIVE_NET_WORTH",
      ),
    );
  });

  it("does not flag positive net worth", () => {
    const result = evaluateRisk(createInput());

    assert.equal(
      result.reasons.some(
        (reason) => reason.code === "NEGATIVE_NET_WORTH",
      ),
      false,
    );
  });
});

// 4. Underwriting status tests

describe("Risk Evaluation - Underwriting Status", () => {
  it("identifies incomplete financial assessments", () => {
    const input = createInput();

    input.financialAssessmentStatus = "REQUIRES_REVIEW";

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "ASSESSMENT_REQUIRES_REVIEW",
      ),
    );
  });

  it("includes financial assessment flags", () => {
    const input = createInput();

    input.financialAssessmentFlags = [
      {
        code: "INCOME_VARIANCE",
        message: "Income requires verification",
        severity: "WARNING",
      },
    ];

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "ASSESSMENT_INCOME_VARIANCE" &&
          reason.severity === "WARNING",
      ),
    );
  });

  it("identifies ineligible applications", () => {
    const input = createInput();

    input.eligibilityStatus = "NOT_ELIGIBLE";

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "NOT_ELIGIBLE" &&
          reason.severity === "CRITICAL",
      ),
    );

    assert.equal(result.recommendation, "MANUAL_REVIEW");
  });

  it("identifies conditional eligibility", () => {
    const input = createInput();

    input.eligibilityStatus = "CONDITIONALLY_ELIGIBLE";

    const result = evaluateRisk(input);

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "CONDITIONAL_ELIGIBILITY",
      ),
    );
  });
});

// 5. Input validation tests

describe("Risk Evaluation - Input Validation", () => {
  it("accepts valid risk input", () => {
    assert.equal(
      riskEvaluationInputSchema.safeParse(createInput()).success,
      true,
    );
  });

  it("rejects invalid application IDs", () => {
    const input = createInput();

    input.applicationId = "invalid-id";

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects negative monthly income", () => {
    const input = createInput();

    input.financials.totalMonthlyIncome = -1000;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects non-finite financial values", () => {
    const input = createInput();

    input.financials.netWorth = Infinity;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects negative employment duration", () => {
    const input = createInput();

    input.applicant.employmentDurationMonths = -1;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects fractional employment duration", () => {
    const input = createInput();

    input.applicant.employmentDurationMonths = 12.5;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects negative projected FOIR", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = -10;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects negative requested EMI", () => {
    const input = createInput();

    input.eligibility.requestedEMI = -1000;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false,
    );
  });

  it("rejects unsupported credit score input", () => {
    const input = createInput();

    assert.equal(
      riskEvaluationInputSchema.safeParse({
        ...input,
        applicant: {
          ...input.applicant,
          creditScore: 850,
        },
      }).success,
      false,
    );
  });

  it("rejects unsupported risk policy input", () => {
    assert.equal(
      riskEvaluationInputSchema.safeParse({
        ...createInput(),
        policy: {},
      }).success,
      false,
    );
  });

  it("rejects client-supplied risk grades", () => {
    assert.equal(
      riskEvaluationInputSchema.safeParse({
        ...createInput(),
        riskGrade: RiskGrade.LOW,
      }).success,
      false,
    );
  });
});

// 6. API request validation tests

describe("Risk Evaluation - Request Validation", () => {
  it("accepts valid calculation requests", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({
        applicationId: APPLICATION_ID,
      }).success,
      true,
    );
  });

  it("rejects missing application IDs", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({}).success,
      false,
    );
  });

  it("rejects invalid calculation identifiers", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({
        applicationId: "invalid-id",
      }).success,
      false,
    );
  });

  it("rejects client-supplied numerical scores", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({
        applicationId: APPLICATION_ID,
        totalScore: 100,
      }).success,
      false,
    );
  });

  it("accepts valid risk record identifiers", () => {
    assert.equal(
      riskIdParamsSchema.safeParse({
        id: APPLICATION_ID,
      }).success,
      true,
    );
  });

  it("rejects invalid risk record identifiers", () => {
    assert.equal(
      riskIdParamsSchema.safeParse({
        id: "invalid-id",
      }).success,
      false,
    );
  });

  it("accepts valid pagination", () => {
    assert.equal(
      riskPaginationSchema.safeParse({
        page: 1,
        limit: 10,
      }).success,
      true,
    );
  });

  it("rejects invalid page numbers", () => {
    assert.equal(
      riskPaginationSchema.safeParse({
        page: 0,
        limit: 10,
      }).success,
      false,
    );
  });

  it("rejects invalid pagination limits", () => {
    assert.equal(
      riskPaginationSchema.safeParse({
        page: 1,
        limit: 101,
      }).success,
      false,
    );
  });
});