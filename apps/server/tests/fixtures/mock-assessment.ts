
import type {
  FinancialAssessmentInput,
} from "@blums/shared";

export const TEST_APPLICATION_ID =
  "BLUMS-TEST-APP-001";

export const TEST_ANALYST_ID =
  "BLUMS-TEST-ANALYST-001";

export const createMockAssessment =
  (): FinancialAssessmentInput => ({
    applicationId: TEST_APPLICATION_ID,

    income: {
      employmentType: "SALARIED",
      grossMonthlyIncome: 75000,
      netMonthlyIncome: 60000,
      otherMonthlyIncome: 0,
      declaredMonthlyIncome: 60000,
      employmentDurationMonths: 36,
    },

    expenses: {
      householdExpenses: 8000,
      rent: 7000,
      utilityExpenses: 2000,
      educationExpenses: 1000,
      medicalExpenses: 1000,
      otherExpenses: 1000,
    },

    assets: {
      bankBalance: 100000,
      fixedDeposits: 100000,
      investments: 50000,
      propertyValue: 0,
      vehicleValue: 250000,
      otherAssets: 0,
    },

    liabilities: {
      existingLoans: [
        {
          loanType: "PERSONAL",
          lenderName: "Mock Bank",
          outstandingAmount: 200000,
          monthlyEMI: 10000,
          remainingTenureMonths: 24,
        },
      ],

      creditCardOutstanding: 0,
      creditCardMonthlyPayment: 0,
      otherLiabilities: 0,
      otherMonthlyDebtPayments: 0,
    },

    proposedEMI: 15000,
  });

export const createMockAssessmentBody = () => {
  const {
    applicationId: _applicationId,
    ...body
  } = createMockAssessment();

  return {
    ...body,
    remarks: "Integration test assessment",
  };
};
