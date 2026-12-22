
/**
 * BLUMS - Financial Assessment Validation
 * Part B: Decision & Analytics
 */

import { z } from "zod";
import { financialAssessmentSchema } from "@blums/shared";

// 1. Application ID validation
export const applicationIdSchema = z
  .string()
  .trim()
  .min(1, "Application ID is required")
  .max(100, "Application ID is too long");

// 2. Optional analyst remarks
export const assessmentRemarksSchema = z
  .string()
  .trim()
  .max(2000, "Remarks cannot exceed 2000 characters")
  .optional();

// 3. Route parameter validation
export const assessmentParamsSchema = z.strictObject({
  applicationId: applicationIdSchema,
});

// 4. Request body validation
export const assessmentBodySchema = z.strictObject({
  income: z.unknown(),
  expenses: z.unknown(),
  assets: z.unknown(),
  liabilities: z.unknown(),
  proposedEMI: z.unknown(),
  remarks: assessmentRemarksSchema,
});

// 5. Complete assessment request validation
export const createAssessmentSchema = z
  .strictObject({
    params: assessmentParamsSchema,
    body: assessmentBodySchema,
  })
  .transform(({ params, body }, ctx) => {
    const { remarks, ...financialInput } = body;

    const result = financialAssessmentSchema.safeParse({
      ...financialInput,
      applicationId: params.applicationId,
    });

    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",
          path: ["body", ...issue.path],
          message: issue.message,
        });
      }

      return z.NEVER;
    }

    return {
      ...result.data,
      remarks,
    };
  });

// 6. Retrieve assessment validation
export const getAssessmentSchema = z.strictObject({
  params: assessmentParamsSchema,
});

// 7. TypeScript input types
export type AssessmentParams = z.infer<
  typeof assessmentParamsSchema
>;

export type CreateAssessmentInput = z.output<
  typeof createAssessmentSchema
>;

export type GetAssessmentInput = z.infer<
  typeof getAssessmentSchema
>;

// 8. Reusable validation functions
export const validateCreateAssessment = (
  params: unknown,
  body: unknown,
) => {
  return createAssessmentSchema.safeParse({
    params,
    body,
  });
};

export const validateGetAssessment = (
  params: unknown,
) => {
  return getAssessmentSchema.safeParse({
    params,
  });
};
