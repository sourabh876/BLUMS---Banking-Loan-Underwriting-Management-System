
/**
 * BLUMS - Eligibility Request Validation
 * Part B: Decision & Analytics
 */

import { z } from "zod";

import {
  calculateEligibilityRequestSchema,
  eligibilityStatusSchema,
} from "@blums/shared";

// ==================================================
// 1. Reusable MongoDB ObjectId validation
// ==================================================

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, {
    message: "Invalid MongoDB ObjectId",
  });

// ==================================================
// 2. Calculate eligibility request
// ==================================================

export const calculateEligibilityBodySchema =
  calculateEligibilityRequestSchema;

// ==================================================
// 3. Eligibility ID parameter validation
// ==================================================

export const eligibilityIdParamsSchema = z
  .object({
    eligibilityId: objectIdSchema,
  })
  .strict();

// ==================================================
// 4. Application ID parameter validation
// ==================================================

export const eligibilityApplicationParamsSchema = z
  .object({
    applicationId: objectIdSchema,
  })
  .strict();

// ==================================================
// 5. Reusable pagination validation
// ==================================================

const paginationNumber = (
  defaultValue: number,
  maximum: number
) =>
  z
    .string()
    .regex(/^[1-9]\d*$/, {
      message: "Must be a positive integer",
    })
    .transform(Number)
    .pipe(
      z.number().int().min(1).max(maximum)
    )
    .default(defaultValue);

// ==================================================
// 6. Eligibility list query validation
// ==================================================

export const eligibilityQuerySchema = z
  .object({
    page: paginationNumber(1, 10000),

    limit: paginationNumber(10, 100),

    applicationId: objectIdSchema.optional(),

    financialAssessmentId:
      objectIdSchema.optional(),

    calculatedBy: objectIdSchema.optional(),

    status: eligibilityStatusSchema.optional(),

    sortBy: z
      .enum([
        "calculatedAt",
        "createdAt",
        "updatedAt",
      ])
      .default("calculatedAt"),

    sortOrder: z
      .enum(["asc", "desc"])
      .default("desc"),
  })
  .strict();

// ==================================================
// 7. Eligibility history query validation
// ==================================================

export const eligibilityHistoryQuerySchema = z
  .object({
    page: paginationNumber(1, 10000),

    limit: paginationNumber(10, 100),
  })
  .strict();

// ==================================================
// 8. Export inferred TypeScript types
// ==================================================

export type CalculateEligibilityBody = z.infer<
  typeof calculateEligibilityBodySchema
>;

export type EligibilityIdParams = z.infer<
  typeof eligibilityIdParamsSchema
>;

export type EligibilityApplicationParams = z.infer<
  typeof eligibilityApplicationParamsSchema
>;

export type EligibilityQuery = z.infer<
  typeof eligibilityQuerySchema
>;

export type EligibilityHistoryQuery = z.infer<
  typeof eligibilityHistoryQuerySchema
>;
