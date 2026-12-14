import { z } from "zod";

import type { RiskEvaluationInput } from "../types/risk.types.js";

const nonNegative = z.number().finite().nonnegative();

const months = z.number().int().nonnegative();

const objectId = z.string().trim().regex(/^[a-f\d]{24}$/i);

// 1. Applicant details

export const riskApplicantSchema = z.object({
  employmentDurationMonths: months,
}).strict();

// 2. Risk evaluation input

export const riskEvaluationInputSchema = z.object({
  applicationId: objectId,

  applicant: riskApplicantSchema,

  financials: z.object({
    totalMonthlyIncome: nonNegative,
    netWorth: z.number().finite(),
  }).strict(),

  financialAssessmentStatus: z.enum([
    "PENDING",
    "IN_PROGRESS",
    "COMPLETED",
    "REQUIRES_REVIEW",
  ]),

  financialAssessmentFlags: z.array(
    z.object({
      code: z.string().min(1),
      message: z.string().min(1),
      severity: z.enum([
        "INFO",
        "WARNING",
        "CRITICAL",
      ]),
    }).strict()
  ),

  eligibility: z.object({
    projectedFOIR: nonNegative.nullable(),
    requestedEMI: nonNegative,
    residualIncomeAfterEMI: z.number().finite(),
  }).strict(),

  eligibilityStatus: z.enum([
    "ELIGIBLE",
    "CONDITIONALLY_ELIGIBLE",
    "NOT_ELIGIBLE",
  ]),
}).strict() satisfies z.ZodType<RiskEvaluationInput>;

// 3. Calculate risk request

export const riskCalculationRequestSchema = z.object({
  applicationId: objectId,
}).strict();

// 4. Risk record ID validation

export const riskIdParamsSchema = z.object({
  id: objectId,
}).strict();

// 5. Pagination validation

export const riskPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
}).strict();