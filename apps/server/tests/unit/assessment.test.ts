
/**
 * BLUMS - Financial Assessment Unit Tests
 * Part B: Decision & Analytics
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  financialAssessmentSchema,
  type FinancialAssessmentInput,
} from "@blums/shared";

import {
  calculateFinancialAssessment,
} from "../../src/modules/assessment/assessment.calculator.js";

// Reusable mock applicant data
const createMockInput = (): FinancialAssessmentInput => ({
  applicationId: "BLUMS-APP-001",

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

// Financial calculation tests
describe("Financial Assessment Calculator", () => {
  it("calculates all financial metrics correctly", () => {
    const result = calculateFinancialAssessment(
      createMockInput(),
    );

    assert.deepEqual(result.metrics, {
      totalMonthlyIncome: 60000,
      totalMonthlyExpenses: 20000,
      totalExistingEMI: 10000,
      totalMonthlyDebtPayments: 10000,
      totalMonthlyObligations: 25000,
      disposableIncome: 30000,
      foir: 41.67,
      dti: 13.33,
      savingsRatio: 66.67,
      totalAssets: 500000,
      totalLiabilities: 200000,
      netWorth: 300000,
    });

    assert.equal(result.applicationId, "BLUMS-APP-001");
    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(result.flags, []);
  });

  it("includes additional monthly income", () => {
    const input = createMockInput();
    input.income.otherMonthlyIncome = 10000;

    const { metrics } = calculateFinancialAssessment(input);

    assert.equal(metrics.totalMonthlyIncome, 70000);
    assert.equal(metrics.disposableIncome, 40000);
    assert.equal(metrics.foir, 35.71);
  });

  it("handles applicants without existing loans", () => {
    const input = createMockInput();
    input.liabilities.existingLoans = [];

    const { metrics } = calculateFinancialAssessment(input);

    assert.equal(metrics.totalExistingEMI, 0);
    assert.equal(metrics.totalLiabilities, 0);
    assert.equal(metrics.disposableIncome, 40000);
    assert.equal(metrics.foir, 25);
    assert.equal(metrics.dti, 0);
  });

  it("includes credit card and other debt payments", () => {
    const input = createMockInput();

    input.liabilities.creditCardOutstanding = 20000;
    input.liabilities.creditCardMonthlyPayment = 2000;
    input.liabilities.otherLiabilities = 30000;
    input.liabilities.otherMonthlyDebtPayments = 3000;

    const { metrics } = calculateFinancialAssessment(input);

    assert.equal(metrics.totalMonthlyDebtPayments, 15000);
    assert.equal(metrics.totalMonthlyObligations, 30000);
    assert.equal(metrics.totalLiabilities, 250000);
    assert.equal(metrics.disposableIncome, 25000);
    assert.equal(metrics.foir, 50);
    assert.equal(metrics.dti, 20);
  });

  it("flags negative disposable income", () => {
    const input = createMockInput();
    input.expenses.householdExpenses = 70000;

    const result = calculateFinancialAssessment(input);

    assert.ok(result.metrics.disposableIncome < 0);
    assert.equal(result.status, "REQUIRES_REVIEW");

    assert.ok(
      result.flags.some(
        ({ code, severity }) =>
          code === "NEGATIVE_DISPOSABLE_INCOME" &&
          severity === "CRITICAL",
      ),
    );
  });

  it("flags insufficient proposed EMI capacity", () => {
    const input = createMockInput();
    input.proposedEMI = 35000;

    const result = calculateFinancialAssessment(input);

    assert.equal(result.status, "REQUIRES_REVIEW");

    assert.ok(
      result.flags.some(
        ({ code }) => code === "INSUFFICIENT_EMI_CAPACITY",
      ),
    );
  });

  it("accepts EMI equal to disposable income", () => {
    const input = createMockInput();
    input.proposedEMI = 30000;

    const result = calculateFinancialAssessment(input);

    assert.ok(
      !result.flags.some(
        ({ code }) => code === "INSUFFICIENT_EMI_CAPACITY",
      ),
    );
  });

  it("flags negative net worth", () => {
    const input = createMockInput();
    input.liabilities.otherLiabilities = 400000;

    const result = calculateFinancialAssessment(input);

    assert.equal(result.metrics.netWorth, -100000);
    assert.equal(result.status, "REQUIRES_REVIEW");

    assert.ok(
      result.flags.some(
        ({ code }) => code === "NEGATIVE_NET_WORTH",
      ),
    );
  });

  it("flags income variance above 15 percent", () => {
    const input = createMockInput();
    input.income.declaredMonthlyIncome = 80000;

    const result = calculateFinancialAssessment(input);

    assert.equal(result.status, "REQUIRES_REVIEW");

    assert.ok(
      result.flags.some(
        ({ code }) => code === "INCOME_VARIANCE",
      ),
    );
  });

  it("does not flag income variance of exactly 15 percent", () => {
    const input = createMockInput();

    input.income.declaredMonthlyIncome = 60000;
    input.income.netMonthlyIncome = 51000;

    const result = calculateFinancialAssessment(input);

    assert.ok(
      !result.flags.some(
        ({ code }) => code === "INCOME_VARIANCE",
      ),
    );
  });

  it("handles missing declared income", () => {
    const input = createMockInput();
    delete input.income.declaredMonthlyIncome;

    const result = calculateFinancialAssessment(input);

    assert.ok(
      !result.flags.some(
        ({ code }) => code === "INCOME_VARIANCE",
      ),
    );
  });

  it("throws an error for zero total income", () => {
    const input = createMockInput();

    input.income.netMonthlyIncome = 0;
    input.income.otherMonthlyIncome = 0;

    assert.throws(
      () => calculateFinancialAssessment(input),
      RangeError,
    );
  });

  it("throws an error for zero gross income", () => {
    const input = createMockInput();
    input.income.grossMonthlyIncome = 0;

    assert.throws(
      () => calculateFinancialAssessment(input),
      RangeError,
    );
  });

  it("does not mutate the original input", () => {
    const input = createMockInput();
    const original = structuredClone(input);

    calculateFinancialAssessment(input);

    assert.deepEqual(input, original);
  });
});

// Zod validation tests
describe("Financial Assessment Schema", () => {
  it("accepts valid financial assessment data", () => {
    const result = financialAssessmentSchema.safeParse(
      createMockInput(),
    );

    assert.equal(result.success, true);
  });

  it("rejects negative monetary values", () => {
    const input = createMockInput();
    input.expenses.rent = -5000;

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects net income exceeding gross income", () => {
    const input = createMockInput();
    input.income.netMonthlyIncome = 90000;

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects zero total monthly income", () => {
    const input = createMockInput();

    input.income.netMonthlyIncome = 0;
    input.income.otherMonthlyIncome = 0;

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects empty application IDs", () => {
    const input = createMockInput();
    input.applicationId = " ";

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects non-finite monetary values", () => {
    const input = createMockInput();
    input.assets.bankBalance = Infinity;

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects fractional employment duration", () => {
    const input = createMockInput();
    input.income.employmentDurationMonths = 12.5;

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });

  it("rejects invalid employment types", () => {
    const input = {
      ...createMockInput(),
      income: {
        ...createMockInput().income,
        employmentType: "INVALID",
      },
    };

    const result = financialAssessmentSchema.safeParse(input);

    assert.equal(result.success, false);
  });
});
