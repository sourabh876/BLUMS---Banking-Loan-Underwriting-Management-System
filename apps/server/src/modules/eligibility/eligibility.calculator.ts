
/**
 * BLUMS - Loan Eligibility Calculator
 * Part B: Decision & Analytics
 *
 * Responsibilities:
 * - Calculate EMI and FOIR
 * - Evaluate repayment capacity
 * - Calculate maximum eligible loan amount
 * - Evaluate lending policies
 * - Generate eligibility decisions and reasons
 */

import { eligibilityInputSchema } from "@blums/shared";

import type {
  EligibilityInput,
  EligibilityMetrics,
  EligibilityReason,
  EligibilityResult,
  EligibilityStatus,
} from "@blums/shared";

// ==================================================
// 1. Financial utility functions
// ==================================================

const roundToTwo = (value: number): number => {
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

const floorToTwo = (value: number): number => {
  return Math.floor(value * 100) / 100;
};

const getMonthlyInterestRate = (
  annualInterestRate: number
): number => {
  return annualInterestRate / 1200;
};

// ==================================================
// 2. Annuity factor
// ==================================================

const calculateAnnuityFactor = (
  annualInterestRate: number,
  tenureMonths: number
): number => {
  const monthlyRate =
    getMonthlyInterestRate(annualInterestRate);

  // Handle zero-interest loans.
  if (monthlyRate === 0) {
    return tenureMonths;
  }

  // Numerically stable annuity calculation.
  return (
    -Math.expm1(
      -tenureMonths * Math.log1p(monthlyRate)
    ) / monthlyRate
  );
};

// ==================================================
// 3. EMI calculation
// ==================================================

export const calculateEMI = (
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): number => {
  if (
    !Number.isFinite(principal) ||
    !Number.isFinite(annualInterestRate) ||
    !Number.isSafeInteger(tenureMonths) ||
    principal < 0 ||
    annualInterestRate < 0 ||
    tenureMonths <= 0
  ) {
    throw new RangeError(
      "Invalid EMI calculation parameters"
    );
  }

  if (principal === 0) {
    return 0;
  }

  const factor = calculateAnnuityFactor(
    annualInterestRate,
    tenureMonths
  );

  return principal / factor;
};

// ==================================================
// 4. FOIR calculation
// ==================================================

export const calculateFOIR = (
  monthlyDebt: number,
  monthlyIncome: number
): number | null => {
  if (
    !Number.isFinite(monthlyDebt) ||
    !Number.isFinite(monthlyIncome) ||
    monthlyDebt < 0 ||
    monthlyIncome < 0
  ) {
    throw new RangeError(
      "Invalid FOIR calculation parameters"
    );
  }

  // Prevent division by zero.
  if (monthlyIncome === 0) {
    return null;
  }

  return (monthlyDebt / monthlyIncome) * 100;
};

// ==================================================
// 5. Maximum affordable loan calculation
// ==================================================

export const calculateLoanAmount = (
  monthlyEMI: number,
  annualInterestRate: number,
  tenureMonths: number
): number => {
  if (
    !Number.isFinite(monthlyEMI) ||
    !Number.isFinite(annualInterestRate) ||
    !Number.isSafeInteger(tenureMonths) ||
    monthlyEMI < 0 ||
    annualInterestRate < 0 ||
    tenureMonths <= 0
  ) {
    throw new RangeError(
      "Invalid loan calculation parameters"
    );
  }

  if (monthlyEMI === 0) {
    return 0;
  }

  return (
    monthlyEMI *
    calculateAnnuityFactor(
      annualInterestRate,
      tenureMonths
    )
  );
};

// ==================================================
// 6. Policy evaluation
// ==================================================

const evaluateEligibility = (
  input: EligibilityInput,
  metrics: EligibilityMetrics
): EligibilityReason[] => {
  const { applicant, loan, policy } = input;

  const reasons: EligibilityReason[] = [];

  const addReason = (
    code: string,
    message: string,
    severity: EligibilityReason["severity"]
  ): void => {
    reasons.push({
      code,
      message,
      severity,
    });
  };

  // Minimum income
  if (
    metrics.totalMonthlyIncome <= 0 ||
    metrics.totalMonthlyIncome < policy.minMonthlyIncome
  ) {
    addReason(
      "INSUFFICIENT_INCOME",
      "Applicant does not meet the minimum income requirement.",
      "CRITICAL"
    );
  }

  // Minimum age
  if (applicant.age < policy.minAge) {
    addReason(
      "MINIMUM_AGE_NOT_MET",
      "Applicant does not meet the minimum age requirement.",
      "CRITICAL"
    );
  }

  // Age at loan maturity
  if (
    metrics.ageAtLoanMaturity >
    policy.maxAgeAtMaturity
  ) {
    addReason(
      "AGE_AT_MATURITY_EXCEEDED",
      "Applicant exceeds the permitted age at loan maturity.",
      "CRITICAL"
    );
  }

  // Employment duration
  if (
    applicant.employmentDurationMonths <
    policy.minEmploymentDurationMonths
  ) {
    addReason(
      "INSUFFICIENT_EMPLOYMENT_DURATION",
      "Applicant does not meet the minimum employment duration.",
      "CRITICAL"
    );
  }

  // Minimum loan amount
  if (loan.requestedAmount < policy.minLoanAmount) {
    addReason(
      "LOAN_AMOUNT_BELOW_MINIMUM",
      "Requested loan amount is below the policy minimum.",
      "CRITICAL"
    );
  }

  // Maximum loan amount
  if (loan.requestedAmount > policy.maxLoanAmount) {
    addReason(
      "LOAN_AMOUNT_ABOVE_MAXIMUM",
      "Requested loan amount exceeds the policy maximum.",
      "WARNING"
    );
  }

  // Loan tenure
  if (
    loan.tenureMonths < policy.minTenureMonths ||
    loan.tenureMonths > policy.maxTenureMonths
  ) {
    addReason(
      "INVALID_LOAN_TENURE",
      "Requested tenure is outside the permitted range.",
      "CRITICAL"
    );
  }

  // Existing FOIR
  if (
    metrics.currentFOIR !== null &&
    metrics.currentFOIR >= policy.maxFOIR
  ) {
    addReason(
      "EXISTING_FOIR_LIMIT_REACHED",
      "Existing debt obligations have reached or exceeded the FOIR limit.",
      "CRITICAL"
    );
  }

  // Minimum residual income
  if (
    metrics.disposableIncome <=
    policy.minResidualIncome
  ) {
    addReason(
      "INSUFFICIENT_DISPOSABLE_INCOME",
      "Applicant has insufficient income available for a new EMI.",
      "CRITICAL"
    );
  }

  // Projected FOIR
  if (
    metrics.projectedFOIR !== null &&
    metrics.projectedFOIR > policy.maxFOIR
  ) {
    addReason(
      "PROJECTED_FOIR_EXCEEDED",
      "The requested loan would exceed the permitted FOIR.",
      "WARNING"
    );
  }

  // Repayment capacity
  if (
    metrics.requestedEMI >
    metrics.maxEligibleEMI
  ) {
    addReason(
      "REQUESTED_EMI_EXCEEDS_CAPACITY",
      "Requested EMI exceeds the applicant's repayment capacity.",
      "WARNING"
    );
  }

  // Residual income after proposed EMI
  if (
    metrics.residualIncomeAfterEMI <
    policy.minResidualIncome
  ) {
    addReason(
      "RESIDUAL_INCOME_BELOW_MINIMUM",
      "Income remaining after the proposed EMI is below the policy minimum.",
      "WARNING"
    );
  }

  // Minimum affordable loan
  if (
    metrics.maxEligibleLoanAmount <
    policy.minLoanAmount
  ) {
    addReason(
      "INSUFFICIENT_LOAN_CAPACITY",
      "Applicant cannot afford the minimum permitted loan amount.",
      "CRITICAL"
    );
  }

  // Requested amount exceeds eligibility
  if (
    loan.requestedAmount >
    metrics.maxEligibleLoanAmount
  ) {
    addReason(
      "REQUESTED_AMOUNT_EXCEEDS_ELIGIBILITY",
      "Requested amount exceeds the maximum eligible loan amount.",
      "WARNING"
    );
  }

  return reasons;
};

// ==================================================
// 7. Determine final eligibility status
// ==================================================

const determineEligibilityStatus = (
  reasons: EligibilityReason[]
): EligibilityStatus => {
  const hasCriticalReason = reasons.some(
    (reason) => reason.severity === "CRITICAL"
  );

  if (hasCriticalReason) {
    return "NOT_ELIGIBLE";
  }

  const hasWarning = reasons.some(
    (reason) => reason.severity === "WARNING"
  );

  if (hasWarning) {
    return "CONDITIONALLY_ELIGIBLE";
  }

  return "ELIGIBLE";
};

// ==================================================
// 8. Main eligibility calculator
// ==================================================

export const calculateEligibility = (
  rawInput: EligibilityInput
): EligibilityResult => {
  // Validate internal calculator input.
  const input = eligibilityInputSchema.parse(rawInput);

  const {
    applicationId,
    applicant,
    loan,
    financials,
    policy,
  } = input;

  // ----------------------------------------------
  // A. Extract financial information
  // ----------------------------------------------

  const {
    totalMonthlyIncome,
    totalMonthlyExpenses,
    totalMonthlyDebtPayments,
  } = financials;

  const existingMonthlyDebt =
    totalMonthlyDebtPayments;

  // ----------------------------------------------
  // B. Calculate disposable income
  // ----------------------------------------------

  const disposableIncome =
    totalMonthlyIncome -
    totalMonthlyExpenses -
    existingMonthlyDebt;

  // ----------------------------------------------
  // C. Calculate current FOIR
  // ----------------------------------------------

  const currentFOIR = calculateFOIR(
    existingMonthlyDebt,
    totalMonthlyIncome
  );

  // ----------------------------------------------
  // D. Calculate maximum affordable EMI
  // ----------------------------------------------

  const maxEMIByFOIR = Math.max(
    0,
    totalMonthlyIncome * (policy.maxFOIR / 100) -
      existingMonthlyDebt
  );

  const maxEMIByDisposableIncome = Math.max(
    0,
    disposableIncome - policy.minResidualIncome
  );

  const maxEligibleEMI = Math.min(
    maxEMIByFOIR,
    maxEMIByDisposableIncome
  );

  // ----------------------------------------------
  // E. Calculate requested loan EMI
  // ----------------------------------------------

  const requestedEMI = calculateEMI(
    loan.requestedAmount,
    loan.annualInterestRate,
    loan.tenureMonths
  );

  // ----------------------------------------------
  // F. Calculate projected FOIR
  // ----------------------------------------------

  const projectedFOIR = calculateFOIR(
    existingMonthlyDebt + requestedEMI,
    totalMonthlyIncome
  );

  // ----------------------------------------------
  // G. Calculate maximum affordable loan
  // ----------------------------------------------

  const maxAffordableLoanAmount =
    calculateLoanAmount(
      maxEligibleEMI,
      loan.annualInterestRate,
      loan.tenureMonths
    );

  const maxEligibleLoanAmount = floorToTwo(
    Math.min(
      maxAffordableLoanAmount,
      policy.maxLoanAmount
    )
  );

  const recommendedLoanAmount = floorToTwo(
    Math.min(
      loan.requestedAmount,
      maxEligibleLoanAmount
    )
  );

  // ----------------------------------------------
  // H. Calculate remaining monthly income
  // ----------------------------------------------

  const residualIncomeAfterEMI =
    disposableIncome - requestedEMI;

  // ----------------------------------------------
  // I. Calculate repayment and interest
  // ----------------------------------------------

  const totalRepaymentAmount =
    requestedEMI * loan.tenureMonths;

  const totalInterestPayable = Math.max(
    0,
    totalRepaymentAmount - loan.requestedAmount
  );

  // ----------------------------------------------
  // J. Calculate age at loan maturity
  // ----------------------------------------------

  const ageAtLoanMaturity =
    applicant.age + loan.tenureMonths / 12;

  // ----------------------------------------------
  // K. Prepare unrounded metrics
  // ----------------------------------------------

  const metrics: EligibilityMetrics = {
    totalMonthlyIncome,
    totalMonthlyExpenses,
    existingMonthlyDebt,
    disposableIncome,
    currentFOIR,
    projectedFOIR,
    maxEMIByFOIR,
    maxEMIByDisposableIncome,
    maxEligibleEMI,
    requestedEMI,
    maxAffordableLoanAmount,
    maxEligibleLoanAmount,
    recommendedLoanAmount,
    residualIncomeAfterEMI,
    totalRepaymentAmount,
    totalInterestPayable,
    ageAtLoanMaturity,
  };

  // Reject numerical overflow.
  for (const value of Object.values(metrics)) {
    if (
      value !== null &&
      !Number.isFinite(value)
    ) {
      throw new RangeError(
        "Eligibility calculation exceeds supported numerical limits"
      );
    }
  }

  // ----------------------------------------------
  // L. Evaluate policies before display rounding
  // ----------------------------------------------

  const reasons = evaluateEligibility(
    input,
    metrics
  );

  const status = determineEligibilityStatus(reasons);

  // ----------------------------------------------
  // M. Generate remarks
  // ----------------------------------------------

  let remarks: string;

  switch (status) {
    case "ELIGIBLE":
      remarks =
        "Applicant meets the configured eligibility requirements.";

      reasons.push({
        code: "ELIGIBILITY_CRITERIA_MET",
        message:
          "Applicant satisfies the configured lending criteria.",
        severity: "INFO",
      });

      break;

    case "CONDITIONALLY_ELIGIBLE":
      remarks =
        "Applicant may qualify for a reduced loan amount, subject to further review.";
      break;

    case "NOT_ELIGIBLE":
      remarks =
        "Applicant does not meet one or more mandatory eligibility requirements.";
      break;
  }

  // ----------------------------------------------
  // N. Return final rounded result
  // ----------------------------------------------

  return {
    applicationId,
    status,

    metrics: {
      totalMonthlyIncome:
        roundToTwo(totalMonthlyIncome),

      totalMonthlyExpenses:
        roundToTwo(totalMonthlyExpenses),

      existingMonthlyDebt:
        roundToTwo(existingMonthlyDebt),

      disposableIncome:
        roundToTwo(disposableIncome),

      currentFOIR:
        currentFOIR === null
          ? null
          : roundToTwo(currentFOIR),

      projectedFOIR:
        projectedFOIR === null
          ? null
          : roundToTwo(projectedFOIR),

      maxEMIByFOIR:
        roundToTwo(maxEMIByFOIR),

      maxEMIByDisposableIncome:
        roundToTwo(maxEMIByDisposableIncome),

      maxEligibleEMI:
        floorToTwo(maxEligibleEMI),

      requestedEMI:
        roundToTwo(requestedEMI),

      maxAffordableLoanAmount:
        floorToTwo(maxAffordableLoanAmount),

      maxEligibleLoanAmount,

      recommendedLoanAmount:
        status === "NOT_ELIGIBLE"
          ? 0
          : recommendedLoanAmount,

      residualIncomeAfterEMI:
        roundToTwo(residualIncomeAfterEMI),

      totalRepaymentAmount:
        roundToTwo(totalRepaymentAmount),

      totalInterestPayable:
        roundToTwo(totalInterestPayable),

      ageAtLoanMaturity:
        roundToTwo(ageAtLoanMaturity),
    },

    reasons,
    remarks,
  };
};
