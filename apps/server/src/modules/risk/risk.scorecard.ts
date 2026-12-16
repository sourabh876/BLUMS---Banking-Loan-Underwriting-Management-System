import {
  RiskGrade,
  riskEvaluationInputSchema,
  type RiskEvaluationInput,
  type RiskEvaluationResult,
  type RiskReason,
} from "@blums/shared";

export function evaluateRisk(
  input: RiskEvaluationInput
): RiskEvaluationResult {
  const data = riskEvaluationInputSchema.parse(input);

  const {
    applicationId,
    financials,
    eligibility,
    eligibilityStatus,
    financialAssessmentStatus,
    financialAssessmentFlags,
  } = data;

  const reasons: RiskReason[] = [];

  const addReason = (
    code: string,
    message: string,
    severity: RiskReason["severity"]
  ): void => {
    reasons.push({ code, message, severity });
  };

  // 1. Monthly income verification

  if (financials.totalMonthlyIncome <= 0) {
    addReason(
      "NO_MONTHLY_INCOME",
      "Applicant has no monthly income",
      "CRITICAL"
    );
  }

  // 2. FOIR verification

  if (eligibility.projectedFOIR === null) {
    addReason(
      "FOIR_UNAVAILABLE",
      "Projected FOIR is unavailable",
      "WARNING"
    );
  }

  // 3. Repayment capacity verification

  if (eligibility.residualIncomeAfterEMI < 0) {
    addReason(
      "INSUFFICIENT_RESIDUAL_INCOME",
      "Applicant has insufficient repayment capacity",
      "CRITICAL"
    );
  } else if (eligibility.residualIncomeAfterEMI === 0) {
    addReason(
      "NO_RESIDUAL_INCOME",
      "No remaining income after the requested EMI",
      "WARNING"
    );
  }

  // 4. Net worth verification

  if (financials.netWorth < 0) {
    addReason(
      "NEGATIVE_NET_WORTH",
      "Applicant liabilities exceed assets",
      "WARNING"
    );
  }

  // 5. Financial Assessment integration

  if (financialAssessmentStatus !== "COMPLETED") {
    addReason(
      "ASSESSMENT_REQUIRES_REVIEW",
      "Financial assessment requires review",
      "WARNING"
    );
  }

  for (const flag of financialAssessmentFlags) {
    addReason(
      `ASSESSMENT_${flag.code}`,
      flag.message,
      flag.severity
    );
  }

  // 6. Eligibility Calculator integration

  if (eligibilityStatus === "NOT_ELIGIBLE") {
    addReason(
      "NOT_ELIGIBLE",
      "Applicant does not meet eligibility requirements",
      "CRITICAL"
    );
  } else if (
    eligibilityStatus === "CONDITIONALLY_ELIGIBLE"
  ) {
    addReason(
      "CONDITIONAL_ELIGIBILITY",
      "Applicant requires additional eligibility review",
      "WARNING"
    );
  }

  // 7. Missing risk evaluation requirements

  addReason(
    "CREDIT_SCORE_UNAVAILABLE",
    "Credit score information is unavailable",
    "WARNING"
  );

  addReason(
    "RISK_POLICY_UNAVAILABLE",
    "Approved risk grading rules are unavailable",
    "WARNING"
  );

  // 8. Return financial risk indicators for manual review

  return {
    applicationId,

    scoreBreakdown: {
      creditScore: null,
      foirScore: null,
      employmentScore: null,
      repaymentCapacityScore: null,
      netWorthScore: null,
      totalScore: null,
    },

    riskGrade: RiskGrade.UNCLASSIFIED,

    recommendation: "MANUAL_REVIEW",

    reasons,

    remarks:
      "Financial risk indicators have been evaluated. " +
      "Final risk classification requires manual review.",
  };
}