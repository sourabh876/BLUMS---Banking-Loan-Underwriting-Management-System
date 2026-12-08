import { z } from "zod";

const nonNegative = z.number().finite().nonnegative();
const percentage = z.number().finite().min(0).max(100);
const months = z.number().int().nonnegative();
const creditScore = z.number().int().min(300).max(900);
const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const riskApplicantSchema = z.object({
  creditScore: creditScore.nullable(),
  employmentDurationMonths: months,
}).strict();

export const riskPolicySchema = z.object({
  minCreditScore: creditScore,
  maxFOIR: percentage.positive(),
  minEmploymentDurationMonths: months,
  minResidualIncome: nonNegative,
  lowRiskMinScore: percentage,
  mediumRiskMinScore: percentage,
}).strict().refine(
  (policy) =>
    policy.lowRiskMinScore > policy.mediumRiskMinScore,
  {
    message: "Invalid risk score thresholds",
    path: ["lowRiskMinScore"],
  }
);

export const riskEvaluationInputSchema = z.object({
  applicationId: z.string().trim().min(1),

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
      severity: z.enum(["INFO", "WARNING", "CRITICAL"]),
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

  policy: riskPolicySchema,
}).strict();

export const riskCalculationRequestSchema = z.object({
  applicationId: objectId,
}).strict();

export const riskIdParamsSchema = z.object({
  id: objectId,
}).strict();

export const riskPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
}).strict();