/**
 * BLUMS - Loan Eligibility Calculator
 * Part B: Decision & Analytics
 */

import { eligibilityInputSchema } from "@blums/shared";

import type {
  EligibilityInput,
  EligibilityMetrics,
  EligibilityReason,
  EligibilityResult,
  EligibilityStatus,
} from "@blums/shared";

// 1. Financial utility functions

const roundToTwo = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const floorToTwo = (value: number): number =>
  Math.floor(value * 100) / 100;

// 2. Annuity factor

const calculateAnnuityFactor = (
  annualInterestRate: number,
  tenureMonths: number,
): number => {
  const monthlyRate = annualInterestRate / 1200;

  if (monthlyRate === 0) {
    return tenureMonths;
  }

  return (
    -Math.expm1(
      -tenureMonths * Math.log1p(monthlyRate),
    ) / monthlyRate
  );
};

// 3. Validate loan calculation parameters

const validateLoanParameters = (
  amount: number,
  annualInterestRate: number,
  tenureMonths: number,
): void => {
  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(annualInterestRate) ||
    !Number.isSafeInteger(tenureMonths) ||
    amount < 0 ||
    annualInterestRate < 0 ||
    tenureMonths <= 0
  ) {
    throw new RangeError(
      "Invalid loan calculation parameters",
    );
  }
};

// 4. EMI calculation

export const calculateEMI = (
  principal: number,
  annualInterestRate: number,
  tenureMonths: number,
): number => {
  validateLoanParameters(
    principal,
    annualInterestRate,
    tenureMonths,
  );

  if (principal === 0) {
    return 0;
  }

  return (
    principal /
    calculateAnnuityFactor(
      annualInterestRate,
      tenureMonths,
    )
  );
};

// 5. FOIR calculation

export const calculateFOIR = (
  monthlyDebt: number,
  monthlyIncome: number,
): number | null => {
  if (
    !Number.isFinite(monthlyDebt) ||
    !Number.isFinite(monthlyIncome) ||
    monthlyDebt < 0 ||
    monthlyIncome < 0
  ) {
    throw new RangeError(
      "Invalid FOIR calculation parameters",
    );
  }

  if (monthlyIncome === 0) {
    return null;
  }

  return (monthlyDebt / monthlyIncome) * 100;
};

// 6. Maximum affordable loan calculation

export const calculateLoanAmount = (
  monthlyEMI: number,
  annualInterestRate: number,
  tenureMonths: number,
): number => {
  validateLoanParameters(
    monthlyEMI,
    annualInterestRate,
    tenureMonths,
  );

  if (monthlyEMI === 0) {
    return 0;
  }

  return (
    monthlyEMI *
    calculateAnnuityFactor(
      annualInterestRate,
      tenureMonths,
    )
  );
};

// 7. Evaluate eligibility requirements

const evaluateEligibility = (
  input: EligibilityInput,
  metrics: EligibilityMetrics,
): EligibilityReason[] => {
  const { loan, policy } = input;

  const reasons: EligibilityReason[] = [];

  const addReason = (
    code: string,
    message: string,
    severity: EligibilityReason["severity"],
  ): void => {
    reasons.push({ code, message, severity });
  };

  // Validate monthly income

  if (metrics.totalMonthlyIncome <= 0) {
    addReason(
      "INSUFFICIENT_INCOME",
      "Applicant has no available monthly income.",
      "CRITICAL",
    );
  }

  // Validate minimum loan amount

  if (loan.requestedAmount < policy.minLoanAmount) {
    addReason(
      "LOAN_AMOUNT_BELOW_MINIMUM",
      "Requested amount is below the product minimum.",
      "CRITICAL",
    );
  }

  // Validate maximum loan amount

  if (loan.requestedAmount > policy.maxLoanAmount) {
    addReason(
      "LOAN_AMOUNT_ABOVE_MAXIMUM",
      "Requested amount exceeds the product maximum.",
      "WARNING",
    );
  }

  // Validate loan tenure

  if (
    loan.tenureMonths < policy.minTenureMonths ||
    loan.tenureMonths > policy.maxTenureMonths
  ) {
    addReason(
      "INVALID_LOAN_TENURE",
      "Requested tenure is outside the product limits.",
      "CRITICAL",
    );
  }

  // Validate disposable income

  if (metrics.disposableIncome <= 0) {
    addReason(
      "INSUFFICIENT_DISPOSABLE_INCOME",
      "Applicant has insufficient disposable income.",
      "CRITICAL",
    );
  }

  // Validate repayment capacity

  if (metrics.requestedEMI > metrics.maxEligibleEMI) {
    addReason(
      "REQUESTED_EMI_EXCEEDS_CAPACITY",
      "Estimated EMI exceeds repayment capacity.",
      "WARNING",
    );
  }

  // Validate minimum affordable loan amount

  if (
    metrics.maxEligibleLoanAmount <
    policy.minLoanAmount
  ) {
    addReason(
      "INSUFFICIENT_LOAN_CAPACITY",
      "Applicant cannot afford the minimum loan amount.",
      "CRITICAL",
    );
  }

  // Validate requested loan amount

  if (
    loan.requestedAmount >
    metrics.maxEligibleLoanAmount
  ) {
    addReason(
      "REQUESTED_AMOUNT_EXCEEDS_ELIGIBILITY",
      "Requested amount exceeds estimated affordability.",
      "WARNING",
    );
  }

  return reasons;
};

// 8. Determine eligibility status

const determineEligibilityStatus = (
  reasons: EligibilityReason[],
): EligibilityStatus => {
  if (
    reasons.some(
      (reason) => reason.severity === "CRITICAL",
    )
  ) {
    return "NOT_ELIGIBLE";
  }

  if (
    reasons.some(
      (reason) => reason.severity === "WARNING",
    )
  ) {
    return "CONDITIONALLY_ELIGIBLE";
  }

  return "ELIGIBLE";
};

// 9. Main eligibility calculator

export const calculateEligibility = (
  rawInput: EligibilityInput,
): EligibilityResult => {
  const input = eligibilityInputSchema.parse(rawInput);

  const {
    applicationId,
    loan,
    financials,
    policy,
  } = input;

  const {
    totalMonthlyIncome,
    totalMonthlyExpenses,
    totalMonthlyDebtPayments,
  } = financials;

  const existingMonthlyDebt =
    totalMonthlyDebtPayments;

  // Calculate disposable income

  const disposableIncome =
    totalMonthlyIncome -
    totalMonthlyExpenses -
    existingMonthlyDebt;

  // Calculate current FOIR

  const currentFOIR = calculateFOIR(
    existingMonthlyDebt,
    totalMonthlyIncome,
  );

  // Calculate estimated repayment capacity

  const maxEMIByDisposableIncome = Math.max(
    0,
    disposableIncome,
  );

  const maxEligibleEMI = floorToTwo(
    maxEMIByDisposableIncome,
  );

  // Calculate requested EMI

  const requestedEMI = calculateEMI(
    loan.requestedAmount,
    loan.annualInterestRate,
    loan.tenureMonths,
  );

  // Calculate projected FOIR

  const projectedFOIR = calculateFOIR(
    existingMonthlyDebt + requestedEMI,
    totalMonthlyIncome,
  );

  // Calculate maximum affordable loan amount

  const maxAffordableLoanAmount =
    calculateLoanAmount(
      maxEligibleEMI,
      loan.annualInterestRate,
      loan.tenureMonths,
    );

  const maxEligibleLoanAmount = floorToTwo(
    Math.min(
      maxAffordableLoanAmount,
      policy.maxLoanAmount,
    ),
  );

  const recommendedLoanAmount = floorToTwo(
    Math.min(
      loan.requestedAmount,
      maxEligibleLoanAmount,
    ),
  );

  // Calculate residual income

  const residualIncomeAfterEMI =
    disposableIncome - requestedEMI;

  // Calculate repayment and interest

  const totalRepaymentAmount =
    requestedEMI * loan.tenureMonths;

  const totalInterestPayable = Math.max(
    0,
    totalRepaymentAmount - loan.requestedAmount,
  );

  // Prepare calculated metrics

  const metrics: EligibilityMetrics = {
    totalMonthlyIncome,
    totalMonthlyExpenses,
    existingMonthlyDebt,
    disposableIncome,
    currentFOIR,
    projectedFOIR,
    maxEMIByDisposableIncome,
    maxEligibleEMI,
    requestedEMI,
    maxAffordableLoanAmount,
    maxEligibleLoanAmount,
    recommendedLoanAmount,
    residualIncomeAfterEMI,
    totalRepaymentAmount,
    totalInterestPayable,
  };

  // Prevent numerical overflow

  for (const value of Object.values(metrics)) {
    if (
      value !== null &&
      !Number.isFinite(value)
    ) {
      throw new RangeError(
        "Eligibility calculation exceeds numerical limits",
      );
    }
  }

  // Evaluate eligibility

  const reasons = evaluateEligibility(
    input,
    metrics,
  );

  const status =
    determineEligibilityStatus(reasons);

  let remarks: string;

  switch (status) {
    case "ELIGIBLE":
      remarks =
        "Applicant meets the available product and estimated affordability requirements, subject to underwriting review.";

      reasons.push({
        code: "ELIGIBILITY_CRITERIA_MET",
        message:
          "Available product and affordability criteria are satisfied.",
        severity: "INFO",
      });

      break;

    case "CONDITIONALLY_ELIGIBLE":
      remarks =
        "Applicant may qualify for a reduced loan amount, subject to review.";
      break;

    case "NOT_ELIGIBLE":
      remarks =
        "Applicant does not meet one or more eligibility requirements.";
      break;
  }

  // Return final result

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

      maxEMIByDisposableIncome:
        floorToTwo(maxEMIByDisposableIncome),

      maxEligibleEMI,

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
    },

    reasons,
    remarks,
  };
};