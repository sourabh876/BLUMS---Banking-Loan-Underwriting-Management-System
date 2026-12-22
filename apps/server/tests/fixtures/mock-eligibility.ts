/**
 * BLUMS - Eligibility Test Fixtures
 * Part B: Decision & Analytics
 */

import type {
  EligibilityInput,
  EligibilityPolicy,
} from "@blums/shared";

// Mock identifiers
export const MOCK_APPLICATION_ID =
  "507f1f77bcf86cd799439011";

export const MOCK_ANALYST_ID =
  "507f1f77bcf86cd799439012";

// Mock loan product policy
export const createMockEligibilityPolicy =
  (): EligibilityPolicy => ({
    minLoanAmount: 50000,
    maxLoanAmount: 1000000,

    minTenureMonths: 12,
    maxTenureMonths: 120,
  });

// Mock eligibility input
export const createMockEligibilityInput =
  (): EligibilityInput => ({
    applicationId: MOCK_APPLICATION_ID,

    applicant: {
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