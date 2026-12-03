
/**
 * BLUMS - Loan Eligibility Validation Schemas
 * Part B: Decision & Analytics
 */

import { z } from "zod";

import type {
  EligibilityInput,
  EligibilityPolicy,
  LoanEligibilityRequest,
  EligibilityApplicantDetails,
  EligibilityFinancialDetails,
} from "../types/eligibility.types.js";

// 1. Reusable validation helpers

const nonNegativeAmount = z.number().nonnegative();

const positiveAmount = z.number().positive();

const percentage = z.number().min(0).max(100);

const nonNegativeInteger = z.number().int().nonnegative();

const positiveInteger = z.number().int().positive();

// 2. Eligibility status

export const eligibilityStatusSchema = z.enum([
  "ELIGIBLE",
  "CONDITIONALLY_ELIGIBLE",
  "NOT_ELIGIBLE",
]);

// 3. Requested loan validation

export const loanEligibilityRequestSchema = z
  .object({
    loanType: z.string().trim().min(1),

    requestedAmount: positiveAmount,

    annualInterestRate: percentage,

    tenureMonths: positiveInteger,
  })
  .strict() satisfies z.ZodType<LoanEligibilityRequest>;

// 4. Applicant information validation

export const eligibilityApplicantSchema = z
  .object({
    age: z.number().int().min(0).max(120),

    employmentDurationMonths: nonNegativeInteger,
  })
  .strict() satisfies z.ZodType<EligibilityApplicantDetails>;

// 5. Financial assessment validation

export const eligibilityFinancialSchema = z
  .object({
    totalMonthlyIncome: nonNegativeAmount,

    totalMonthlyExpenses: nonNegativeAmount,

    totalMonthlyDebtPayments: nonNegativeAmount,
  })
  .strict() satisfies z.ZodType<EligibilityFinancialDetails>;

// 6. Bank eligibility policy validation

export const eligibilityPolicySchema = z
  .object({
    minMonthlyIncome: nonNegativeAmount,

    maxFOIR: percentage,

    minLoanAmount: positiveAmount,

    maxLoanAmount: positiveAmount,

    minTenureMonths: positiveInteger,

    maxTenureMonths: positiveInteger,

    minAge: z.number().int().min(0).max(120),

    maxAgeAtMaturity: z.number().int().min(0).max(120),

    minEmploymentDurationMonths: nonNegativeInteger,

    minResidualIncome: nonNegativeAmount,
  })
  .strict()
  .refine(
    (policy) =>
      policy.maxLoanAmount >= policy.minLoanAmount,
    {
      message:
        "Maximum loan amount must be greater than or equal to minimum loan amount",
      path: ["maxLoanAmount"],
    }
  )
  .refine(
    (policy) =>
      policy.maxTenureMonths >= policy.minTenureMonths,
    {
      message:
        "Maximum tenure must be greater than or equal to minimum tenure",
      path: ["maxTenureMonths"],
    }
  )
  .refine(
    (policy) =>
      policy.maxAgeAtMaturity >= policy.minAge,
    {
      message:
        "Maximum age at maturity must be greater than or equal to minimum age",
      path: ["maxAgeAtMaturity"],
    }
  ) satisfies z.ZodType<EligibilityPolicy>;

// 7. Complete internal calculator input

export const eligibilityInputSchema = z
  .object({
    applicationId: z.string().trim().min(1),

    applicant: eligibilityApplicantSchema,

    loan: loanEligibilityRequestSchema,

    financials: eligibilityFinancialSchema,

    policy: eligibilityPolicySchema,
  })
  .strict() satisfies z.ZodType<EligibilityInput>;

// 8. API request validation
// The backend will retrieve applicant information,
// financial assessment and lending policy itself.

export const calculateEligibilityRequestSchema = z
  .object({
    applicationId: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{24}$/, {
        message: "Invalid application ID",
      }),
  })
  .strict();

// 9. Infer request type directly from Zod

export type CalculateEligibilityRequest = z.infer<
  typeof calculateEligibilityRequestSchema
>;
