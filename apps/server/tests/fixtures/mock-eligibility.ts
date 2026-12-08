
/**
 * BLUMS - Eligibility Test Fixtures
 * Part B: Decision & Analytics
 */

import type {
  EligibilityInput,
  EligibilityPolicy,
} from "@blums/shared";

export const MOCK_APPLICATION_ID =
  "507f1f77bcf86cd799439011";

export const MOCK_ANALYST_ID =
  "507f1f77bcf86cd799439012";

export const createMockEligibilityPolicy =
  (): EligibilityPolicy => ({
    minMonthlyIncome: 25000,
    maxFOIR: 50,

    minLoanAmount: 50000,
    maxLoanAmount: 1000000,

    minTenureMonths: 12,
    maxTenureMonths: 120,

    minAge: 21,
    maxAgeAtMaturity: 65,

    minEmploymentDurationMonths: 12,
    minResidualIncome: 5000,
  });

export const createMockEligibilityInput =
  (): EligibilityInput => ({
    applicationId: MOCK_APPLICATION_ID,

    applicant: {
      age: 30,
      employmentDurationMonths: 24,
    },

    loan: {
      loanType: "PERSONAL",
      requestedAmount: 500000,
      annualInterestRate: 10,
      tenureMonths: 60,
    },

    financials: {
      totalMonthlyIncome: 50000,
      totalMonthlyExpenses: 15000,
      totalMonthlyDebtPayments: 10000,
    },

    policy: createMockEligibilityPolicy(),
  });
