
import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID.");

const applicationFields = {
  loanProductId: objectIdSchema,

  requestedAmount: z
    .number()
    .positive("Requested amount must be greater than zero.")
    .max(1_000_000_000),

  loanTenureMonths: z
    .number()
    .int("Tenure must be a whole number.")
    .min(1)
    .max(480),

  purpose: z
    .string()
    .trim()
    .min(10, "Please provide more details about the loan purpose.")
    .max(500),
};

export const createLoanApplicationSchema = z
  .object(applicationFields)
  .strict();

export const updateLoanApplicationSchema = z
  .object({
    loanProductId: applicationFields.loanProductId.optional(),
    requestedAmount: applicationFields.requestedAmount.optional(),
    loanTenureMonths: applicationFields.loanTenureMonths.optional(),
    purpose: applicationFields.purpose.optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided."
  );

export const loanApplicationParamsSchema = z
  .object({
    applicationId: objectIdSchema,
  })
  .strict();

export const listLoanApplicationsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    status: z.enum([
      "DRAFT",
      "SUBMITTED",
      "UNDER_REVIEW",
      "MORE_INFO_REQUIRED",
      "ASSESSMENT_IN_PROGRESS",
      "ASSESSMENT_COMPLETED",
      "PENDING_APPROVAL",
      "APPROVED",
      "REJECTED",
      "CANCELLED",
      "WITHDRAWN",
    ]).optional(),
  })
  .strict();

export const submitLoanApplicationSchema = z
  .object({})
  .strict();


export type CreateLoanApplicationInput = z.infer<
  typeof createLoanApplicationSchema
>;

export type UpdateLoanApplicationInput = z.infer<
  typeof updateLoanApplicationSchema
>;


export const assignLoanApplicationSchema = z
  .object({
    assignedTo: objectIdSchema,
  })
  .strict();

export const reviewLoanApplicationSchema = z
  .object({
    status: z.enum([
      "UNDER_REVIEW",
      "MORE_INFO_REQUIRED",
    ]),
    remarks: z
      .string()
      .trim()
      .min(5, "Please provide meaningful review remarks.")
      .max(1000),
  })
  .strict();

export type AssignLoanApplicationInput = z.infer<
  typeof assignLoanApplicationSchema
>;

export type ReviewLoanApplicationInput = z.infer<
  typeof reviewLoanApplicationSchema
>;
