
/**
 * BLUMS - Financial Assessment Validation
 * Part B: Decision & Analytics
 */

import { z } from "zod";

const moneySchema = z.number().finite().nonnegative();
const monthsSchema = z.number().int().nonnegative();
const requiredString = z.string().trim().min(1);

export const employmentTypeSchema = z.enum([
  "SALARIED",
  "SELF_EMPLOYED",
  "BUSINESS_OWNER",
  "RETIRED",
  "OTHER",
]);

export const existingLoanSchema = z.object({
  loanType: requiredString,
  lenderName: requiredString,
  outstandingAmount: moneySchema,
  monthlyEMI: moneySchema,
  remainingTenureMonths: monthsSchema,
});

export const incomeDetailsSchema = z.object({
  employmentType: employmentTypeSchema,
  grossMonthlyIncome: moneySchema,
  netMonthlyIncome: moneySchema,
  otherMonthlyIncome: moneySchema,
  declaredMonthlyIncome: moneySchema.optional(),
  employmentDurationMonths: monthsSchema,
}).superRefine((income, ctx) => {
  if (income.netMonthlyIncome > income.grossMonthlyIncome) {
    ctx.addIssue({
      code: "custom",
      path: ["netMonthlyIncome"],
      message: "Net income cannot exceed gross income",
    });
  }

  if (income.netMonthlyIncome + income.otherMonthlyIncome <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["netMonthlyIncome"],
      message: "Total monthly income must be greater than zero",
    });
  }

  if (income.grossMonthlyIncome <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["grossMonthlyIncome"],
      message: "Gross monthly income must be greater than zero",
    });
  }
});

export const expenseDetailsSchema = z.object({
  householdExpenses: moneySchema,
  rent: moneySchema,
  utilityExpenses: moneySchema,
  educationExpenses: moneySchema,
  medicalExpenses: moneySchema,
  otherExpenses: moneySchema,
});

export const assetDetailsSchema = z.object({
  bankBalance: moneySchema,
  fixedDeposits: moneySchema,
  investments: moneySchema,
  propertyValue: moneySchema,
  vehicleValue: moneySchema,
  otherAssets: moneySchema,
});

export const liabilityDetailsSchema = z.object({
  existingLoans: z.array(existingLoanSchema),
  creditCardOutstanding: moneySchema,
  creditCardMonthlyPayment: moneySchema,
  otherLiabilities: moneySchema,
  otherMonthlyDebtPayments: moneySchema,
});

export const financialAssessmentSchema = z.object({
  applicationId: requiredString,
  income: incomeDetailsSchema,
  expenses: expenseDetailsSchema,
  assets: assetDetailsSchema,
  liabilities: liabilityDetailsSchema,
  proposedEMI: moneySchema,
});

export type ValidatedFinancialAssessmentInput = z.infer<
  typeof financialAssessmentSchema
>;
