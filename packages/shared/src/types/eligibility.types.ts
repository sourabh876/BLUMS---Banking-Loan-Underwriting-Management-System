
/**
 * BLUMS - Loan Eligibility Types
 * Part B: Decision & Analytics
 */

import type {
  FinancialAssessmentMetrics,
} from "./assessment.types.js";

// 1. Eligibility decision status

export type EligibilityStatus =
  | "ELIGIBLE"
  | "CONDITIONALLY_ELIGIBLE"
  | "NOT_ELIGIBLE";

export type EligibilityReasonSeverity =
  | "INFO"
  | "WARNING"
  | "CRITICAL";

// 2. Requested loan information

export interface LoanEligibilityRequest {
  loanType: string;
  requestedAmount: number;
  annualInterestRate: number;
  tenureMonths: number;
}

// 3. Applicant information

export interface EligibilityApplicantDetails {
  age: number;
  employmentDurationMonths: number;
}

// 4. Configurable bank policies

export interface EligibilityPolicy {
  minMonthlyIncome: number;
  maxFOIR: number;

  minLoanAmount: number;
  maxLoanAmount: number;

  minTenureMonths: number;
  maxTenureMonths: number;

  minAge: number;
  maxAgeAtMaturity: number;

  minEmploymentDurationMonths: number;
  minResidualIncome: number;
}

// 5. Reuse Financial Assessment metrics

export type EligibilityFinancialDetails = Pick<
  FinancialAssessmentMetrics,
  | "totalMonthlyIncome"
  | "totalMonthlyExpenses"
  | "totalMonthlyDebtPayments"
>;

// 6. Complete calculator input

export interface EligibilityInput {
  applicationId: string;
  applicant: EligibilityApplicantDetails;
  loan: LoanEligibilityRequest;
  financials: EligibilityFinancialDetails;
  policy: EligibilityPolicy;
}

// 7. Calculated eligibility metrics

export interface EligibilityMetrics {
  totalMonthlyIncome: number;
  totalMonthlyExpenses: number;
  existingMonthlyDebt: number;

  disposableIncome: number;

  currentFOIR: number | null;
  projectedFOIR: number | null;

  maxEMIByFOIR: number;
  maxEMIByDisposableIncome: number;
  maxEligibleEMI: number;

  requestedEMI: number;

  maxAffordableLoanAmount: number;
  maxEligibleLoanAmount: number;
  recommendedLoanAmount: number;

  residualIncomeAfterEMI: number;

  totalRepaymentAmount: number;
  totalInterestPayable: number;

  ageAtLoanMaturity: number;
}

// 8. Eligibility decision reasons

export interface EligibilityReason {
  code: string;
  message: string;
  severity: EligibilityReasonSeverity;
}

// 9. Final calculator result

export interface EligibilityResult {
  applicationId: string;
  status: EligibilityStatus;
  metrics: EligibilityMetrics;
  reasons: EligibilityReason[];
  remarks?: string;
}

// 10. Complete database record

export interface Eligibility
  extends EligibilityInput,
    EligibilityResult {
  id: string;
  financialAssessmentId: string;
  calculatedBy: string;
  calculatedAt: string;
  createdAt: string;
  updatedAt: string;
}
