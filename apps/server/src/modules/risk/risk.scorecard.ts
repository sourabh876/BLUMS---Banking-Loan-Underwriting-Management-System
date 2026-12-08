import {
  RiskGrade,
  riskEvaluationInputSchema,
  type RiskEvaluationInput,
  type RiskEvaluationResult,
  type RiskReason,
  type RiskRecommendation,
} from "@blums/shared";

const WEIGHTS = {
  credit: 35,
  foir: 25,
  employment: 15,
  repayment: 15,
  netWorth: 10,
} as const;

const round = (value: number): number =>
  Math.round(value * 100) / 100;

const weightedScore = (ratio: number, weight: number): number =>
  round(Math.max(0, Math.min(1, ratio)) * weight);

const ratio = (value: number, minimum: number): number =>
  minimum === 0 ? Number(value >= 0) : value / minimum;

export function evaluateRisk(
  input: RiskEvaluationInput
): RiskEvaluationResult {
  const data = riskEvaluationInputSchema.parse(input);

  const {
    applicationId,
    applicant,
    financials,
    eligibility,
    policy,
  } = data;

  const reasons: RiskReason[] = [];

  const addReason = (
    code: string,
    message: string,
    severity: RiskReason["severity"]
  ): void => {
    reasons.push({ code, message, severity });
  };

  // Calculate individual scores

  const scores = {
    creditScore: weightedScore(
      applicant.creditScore === null
        ? 0
        : (applicant.creditScore - 300) / 600,
      WEIGHTS.credit
    ),

    foirScore: weightedScore(
      eligibility.projectedFOIR === null
        ? 0
        : 1 - eligibility.projectedFOIR / policy.maxFOIR,
      WEIGHTS.foir
    ),

    employmentScore: weightedScore(
      ratio(
        applicant.employmentDurationMonths,
        policy.minEmploymentDurationMonths
      ),
      WEIGHTS.employment
    ),

    repaymentCapacityScore: weightedScore(
      ratio(
        eligibility.residualIncomeAfterEMI,
        policy.minResidualIncome
      ),
      WEIGHTS.repayment
    ),

    netWorthScore: weightedScore(
      financials.totalMonthlyIncome > 0
        ? financials.netWorth /
          financials.totalMonthlyIncome / 12
        : 0,
      WEIGHTS.netWorth
    ),
  };

  const totalScore = round(
    Object.values(scores).reduce(
      (total, score) => total + score,
      0
    )
  );

  // Credit score verification

  if (applicant.creditScore === null) {
    addReason(
      "CREDIT_SCORE_UNAVAILABLE",
      "Credit score is unavailable",
      "WARNING"
    );
  } else if (applicant.creditScore < policy.minCreditScore) {
    addReason(
      "LOW_CREDIT_SCORE",
      "Credit score is below the minimum requirement",
      "CRITICAL"
    );
  }

  // FOIR verification

  if (eligibility.projectedFOIR === null) {
    addReason(
      "FOIR_UNAVAILABLE",
      "Projected FOIR is unavailable",
      "CRITICAL"
    );
  } else if (eligibility.projectedFOIR > policy.maxFOIR) {
    addReason(
      "HIGH_FOIR",
      "Projected FOIR exceeds the policy limit",
      "CRITICAL"
    );
  }

  // Employment verification

  if (
    applicant.employmentDurationMonths <
    policy.minEmploymentDurationMonths
  ) {
    addReason(
      "UNSTABLE_EMPLOYMENT",
      "Employment duration is below the minimum requirement",
      "WARNING"
    );
  }

  // Repayment capacity verification

  if (
    eligibility.residualIncomeAfterEMI <
    policy.minResidualIncome
  ) {
    addReason(
      "INSUFFICIENT_RESIDUAL_INCOME",
      "Insufficient repayment capacity",
      "CRITICAL"
    );
  }

  if (financials.totalMonthlyIncome <= 0) {
    addReason(
      "NO_MONTHLY_INCOME",
      "Applicant has no monthly income",
      "CRITICAL"
    );
  }

  if (financials.netWorth < 0) {
    addReason(
      "NEGATIVE_NET_WORTH",
      "Liabilities exceed assets",
      "WARNING"
    );
  }

  // Financial Assessment integration

  if (data.financialAssessmentStatus !== "COMPLETED") {
    addReason(
      "ASSESSMENT_REQUIRES_REVIEW",
      "Financial assessment requires review",
      "WARNING"
    );
  }

  for (const flag of data.financialAssessmentFlags) {
    addReason(
      `ASSESSMENT_${flag.code}`,
      flag.message,
      flag.severity
    );
  }

  // Eligibility Calculator integration

  if (data.eligibilityStatus === "NOT_ELIGIBLE") {
    addReason(
      "NOT_ELIGIBLE",
      "Applicant does not meet eligibility requirements",
      "CRITICAL"
    );
  } else if (
    data.eligibilityStatus === "CONDITIONALLY_ELIGIBLE"
  ) {
    addReason(
      "CONDITIONAL_ELIGIBILITY",
      "Applicant requires additional review",
      "WARNING"
    );
  }

  // Risk classification

  const hasCritical = reasons.some(
    ({ severity }) => severity === "CRITICAL"
  );

  const hasWarning = reasons.some(
    ({ severity }) => severity === "WARNING"
  );

  let riskGrade: RiskGrade;

  if (hasCritical || totalScore < policy.mediumRiskMinScore) {
    riskGrade = RiskGrade.HIGH;
  } else if (hasWarning || totalScore < policy.lowRiskMinScore) {
    riskGrade = RiskGrade.MEDIUM;
  } else {
    riskGrade = RiskGrade.LOW;
  }

  const recommendations: Record<RiskGrade, RiskRecommendation> = {
    [RiskGrade.LOW]: "RECOMMEND_APPROVAL",
    [RiskGrade.MEDIUM]: "MANUAL_REVIEW",
    [RiskGrade.HIGH]: "RECOMMEND_REJECTION",
  };

  return {
    applicationId,
    scoreBreakdown: {
      ...scores,
      totalScore,
    },
    riskGrade,
    recommendation: recommendations[riskGrade],
    reasons,
  };
}