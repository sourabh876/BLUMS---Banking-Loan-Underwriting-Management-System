import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  RiskGrade,
  riskEvaluationInputSchema,
  riskPolicySchema,
  riskCalculationRequestSchema,
  riskIdParamsSchema,
  riskPaginationSchema,
  type RiskEvaluationInput,
} from "@blums/shared";

import { evaluateRisk } from "../../src/modules/risk/risk.scorecard.js";

// 1. Reusable test data

const createInput = (): RiskEvaluationInput => ({
  applicationId: "507f1f77bcf86cd799439011",

  applicant: {
    creditScore: 850,
    employmentDurationMonths: 60,
  },

  financials: {
    totalMonthlyIncome: 80000,
    netWorth: 1500000,
  },

  financialAssessmentStatus: "COMPLETED",
  financialAssessmentFlags: [],

  eligibility: {
    projectedFOIR: 20,
    requestedEMI: 10000,
    residualIncomeAfterEMI: 40000,
  },

  eligibilityStatus: "ELIGIBLE",

  policy: {
    minCreditScore: 650,
    maxFOIR: 50,
    minEmploymentDurationMonths: 12,
    minResidualIncome: 10000,
    lowRiskMinScore: 75,
    mediumRiskMinScore: 50,
  },
});

// 2. Risk score calculation

describe("Risk Evaluation - Score Calculation", () => {
  it("calculates individual risk scores correctly", () => {
    const result = evaluateRisk(createInput());

    assert.deepEqual(result.scoreBreakdown, {
      creditScore: 32.08,
      foirScore: 15,
      employmentScore: 15,
      repaymentCapacityScore: 15,
      netWorthScore: 10,
      totalScore: 87.08,
    });
  });

  it("returns a maximum score of 100", () => {
    const input = createInput();

    input.applicant.creditScore = 900;
    input.eligibility.projectedFOIR = 0;

    const result = evaluateRisk(input);

    assert.equal(result.scoreBreakdown.totalScore, 100);
  });

  it("prevents negative component scores", () => {
    const input = createInput();

    input.financials.netWorth = -50000;
    input.eligibility.projectedFOIR = 80;
    input.eligibility.residualIncomeAfterEMI = -10000;

    const result = evaluateRisk(input);

    assert.equal(result.scoreBreakdown.netWorthScore, 0);
    assert.equal(result.scoreBreakdown.foirScore, 0);
    assert.equal(result.scoreBreakdown.repaymentCapacityScore, 0);
  });

  it("handles zero monthly income safely", () => {
    const input = createInput();

    input.financials.totalMonthlyIncome = 0;

    const result = evaluateRisk(input);

    assert.equal(result.scoreBreakdown.netWorthScore, 0);
    assert.equal(result.riskGrade, RiskGrade.HIGH);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "NO_MONTHLY_INCOME"
      )
    );
  });

  it("handles zero minimum employment and residual income", () => {
    const input = createInput();

    input.policy.minEmploymentDurationMonths = 0;
    input.policy.minResidualIncome = 0;

    const result = evaluateRisk(input);

    assert.equal(result.scoreBreakdown.employmentScore, 15);
    assert.equal(result.scoreBreakdown.repaymentCapacityScore, 15);
    assert.ok(Number.isFinite(result.scoreBreakdown.totalScore));
  });

  it("does not mutate the original input", () => {
    const input = createInput();
    const original = structuredClone(input);

    evaluateRisk(input);

    assert.deepEqual(input, original);
  });
});

// 3. Risk classification and recommendations

describe("Risk Evaluation - Risk Classification", () => {
  it("classifies a qualified applicant as LOW risk", () => {
    const result = evaluateRisk(createInput());

    assert.equal(result.riskGrade, RiskGrade.LOW);
    assert.equal(result.recommendation, "RECOMMEND_APPROVAL");
    assert.equal(result.reasons.length, 0);
  });

  it("classifies moderate scores as MEDIUM risk", () => {
    const input = createInput();

    input.applicant.creditScore = 700;
    input.eligibility.projectedFOIR = 40;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);
    assert.equal(result.recommendation, "MANUAL_REVIEW");
  });

  it("classifies low credit scores as HIGH risk", () => {
    const input = createInput();

    input.applicant.creditScore = 500;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);
    assert.equal(result.recommendation, "RECOMMEND_REJECTION");

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "LOW_CREDIT_SCORE"
      )
    );
  });

  it("classifies scores below the medium threshold as HIGH risk", () => {
    const input = createInput();

    input.policy.mediumRiskMinScore = 90;
    input.policy.lowRiskMinScore = 95;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);
  });

  it("accepts a score equal to the low risk threshold", () => {
    const input = createInput();

    input.policy.lowRiskMinScore = 87.08;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.LOW);
  });

  it("accepts a score equal to the medium risk threshold", () => {
    const input = createInput();

    input.policy.mediumRiskMinScore = 87.08;
    input.policy.lowRiskMinScore = 95;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);
  });
});

// 4. Credit score verification

describe("Risk Evaluation - Credit Score", () => {
  it("handles unavailable credit scores", () => {
    const input = createInput();

    input.applicant.creditScore = null;

    const result = evaluateRisk(input);

    assert.equal(result.scoreBreakdown.creditScore, 0);

    assert.ok(
      result.reasons.some(
        ({ code, severity }) =>
          code === "CREDIT_SCORE_UNAVAILABLE" &&
          severity === "WARNING"
      )
    );
  });

  it("accepts credit score equal to the policy minimum", () => {
    const input = createInput();

    input.applicant.creditScore = input.policy.minCreditScore;

    const result = evaluateRisk(input);

    assert.ok(
      !result.reasons.some(
        ({ code }) => code === "LOW_CREDIT_SCORE"
      )
    );
  });
});

// 5. Financial risk factors

describe("Risk Evaluation - Financial Risk Factors", () => {
  it("flags projected FOIR above the policy limit", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = 70;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);

    assert.ok(
      result.reasons.some(({ code }) => code === "HIGH_FOIR")
    );
  });

  it("accepts FOIR equal to the policy limit", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = input.policy.maxFOIR;

    const result = evaluateRisk(input);

    assert.ok(
      !result.reasons.some(({ code }) => code === "HIGH_FOIR")
    );
  });

  it("handles unavailable projected FOIR", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = null;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);
    assert.equal(result.scoreBreakdown.foirScore, 0);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "FOIR_UNAVAILABLE"
      )
    );
  });

  it("flags insufficient employment duration", () => {
    const input = createInput();

    input.applicant.employmentDurationMonths = 6;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "UNSTABLE_EMPLOYMENT"
      )
    );
  });

  it("flags insufficient repayment capacity", () => {
    const input = createInput();

    input.eligibility.residualIncomeAfterEMI = 5000;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "INSUFFICIENT_RESIDUAL_INCOME"
      )
    );
  });

  it("accepts residual income equal to the minimum", () => {
    const input = createInput();

    input.eligibility.residualIncomeAfterEMI =
      input.policy.minResidualIncome;

    const result = evaluateRisk(input);

    assert.ok(
      !result.reasons.some(
        ({ code }) => code === "INSUFFICIENT_RESIDUAL_INCOME"
      )
    );
  });

  it("flags negative net worth", () => {
    const input = createInput();

    input.financials.netWorth = -100000;

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "NEGATIVE_NET_WORTH"
      )
    );
  });
});

// 6. Financial Assessment and Eligibility integration logic

describe("Risk Evaluation - Upstream Module Rules", () => {
  it("flags incomplete financial assessment", () => {
    const input = createInput();

    input.financialAssessmentStatus = "PENDING";

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "ASSESSMENT_REQUIRES_REVIEW"
      )
    );
  });

  it("preserves financial assessment warning flags", () => {
    const input = createInput();

    input.financialAssessmentFlags = [
      {
        code: "INCOME_VARIANCE",
        message: "Income requires verification",
        severity: "WARNING",
      },
    ];

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);

    assert.ok(
      result.reasons.some(
        ({ code }) => code === "ASSESSMENT_INCOME_VARIANCE"
      )
    );
  });

  it("classifies critical assessment flags as HIGH risk", () => {
    const input = createInput();

    input.financialAssessmentFlags = [
      {
        code: "INSUFFICIENT_INCOME",
        message: "Income is insufficient",
        severity: "CRITICAL",
      },
    ];

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);
  });

  it("does not downgrade risk for informational flags", () => {
    const input = createInput();

    input.financialAssessmentFlags = [
      {
        code: "VERIFIED",
        message: "Financial information verified",
        severity: "INFO",
      },
    ];

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.LOW);
  });

  it("classifies ineligible applicants as HIGH risk", () => {
    const input = createInput();

    input.eligibilityStatus = "NOT_ELIGIBLE";

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.HIGH);
    assert.equal(result.recommendation, "RECOMMEND_REJECTION");
  });

  it("classifies conditionally eligible applicants as MEDIUM risk", () => {
    const input = createInput();

    input.eligibilityStatus = "CONDITIONALLY_ELIGIBLE";

    const result = evaluateRisk(input);

    assert.equal(result.riskGrade, RiskGrade.MEDIUM);
    assert.equal(result.recommendation, "MANUAL_REVIEW");
  });
});

// 7. Schema validation

describe("Risk Evaluation - Schema Validation", () => {
  it("accepts valid risk evaluation input", () => {
    assert.equal(
      riskEvaluationInputSchema.safeParse(createInput()).success,
      true
    );
  });

  it("rejects credit scores below 300", () => {
    const input = createInput();

    input.applicant.creditScore = 299;

    assert.equal(
      riskEvaluationInputSchema.safeParse(input).success,
      false
    );
  });

  it("rejects credit scores above 900", () => {
    const input = createInput();

    input.applicant.creditScore = 901;

    assert.throws(() => evaluateRisk(input));
  });

  it("rejects fractional employment duration", () => {
    const input = createInput();

    input.applicant.employmentDurationMonths = 12.5;

    assert.throws(() => evaluateRisk(input));
  });

  it("rejects negative monthly income", () => {
    const input = createInput();

    input.financials.totalMonthlyIncome = -1000;

    assert.throws(() => evaluateRisk(input));
  });

  it("rejects non-finite financial values", () => {
    const input = createInput();

    input.financials.netWorth = Infinity;

    assert.throws(() => evaluateRisk(input));
  });

  it("rejects negative projected FOIR", () => {
    const input = createInput();

    input.eligibility.projectedFOIR = -10;

    assert.throws(() => evaluateRisk(input));
  });

  it("rejects invalid risk policy thresholds", () => {
    const { policy } = createInput();

    policy.lowRiskMinScore = 40;
    policy.mediumRiskMinScore = 60;

    assert.equal(riskPolicySchema.safeParse(policy).success, false);
  });

  it("rejects a zero maximum FOIR policy", () => {
    const { policy } = createInput();

    policy.maxFOIR = 0;

    assert.equal(riskPolicySchema.safeParse(policy).success, false);
  });

  it("rejects empty application IDs", () => {
    const input = createInput();

    input.applicationId = "";

    assert.throws(() => evaluateRisk(input));
  });

  it("accepts a valid application ObjectId", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({
        applicationId: "507f1f77bcf86cd799439011",
      }).success,
      true
    );
  });

  it("rejects invalid risk record IDs", () => {
    assert.equal(
      riskIdParamsSchema.safeParse({
        id: "invalid-id",
      }).success,
      false
    );
  });

  it("rejects client-supplied risk scores", () => {
    assert.equal(
      riskCalculationRequestSchema.safeParse({
        applicationId: "507f1f77bcf86cd799439011",
        totalScore: 100,
      }).success,
      false
    );
  });

  it("applies default pagination values", () => {
    assert.deepEqual(riskPaginationSchema.parse({}), {
      page: 1,
      limit: 10,
    });
  });

  it("rejects invalid pagination values", () => {
    assert.equal(
      riskPaginationSchema.safeParse({
        page: 0,
        limit: 101,
      }).success,
      false
    );
  });
});