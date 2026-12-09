
import { z } from "zod";

import {
  LOAN_PRODUCT_STATUSES,
  LOAN_CATEGORIES,
  INTEREST_TYPES,
  PROCESSING_FEE_TYPES,
} from "@blums/shared";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ID.");

const loanProductFields = {
  name: z
    .string()
    .trim()
    .min(3, "Product name must contain at least 3 characters.")
    .max(100),

  code: z
    .string()
    .trim()
    .min(2, "Product code must contain at least 2 characters.")
    .max(30)
    .regex(
      /^[A-Z0-9_-]+$/i,
      "Product code can contain only letters, numbers, underscores and hyphens."
    ),

  category: z.enum(LOAN_CATEGORIES),

  description: z
    .string()
    .trim()
    .max(1000),

  minAmount: z.number().positive(),

  maxAmount: z.number().positive(),

  minTenureMonths: z.number().int().positive(),

  maxTenureMonths: z.number().int().positive(),

  interestType: z.enum(INTEREST_TYPES),

  minInterestRate: z.number().min(0).max(100),

  maxInterestRate: z.number().min(0).max(100),

  processingFeeType: z.enum(PROCESSING_FEE_TYPES),

  processingFeeValue: z.number().min(0),
};

// Shared cross-field business validation.
const validateLoanProductRules = (
  data: {
    minAmount: number;
    maxAmount: number;
    minTenureMonths: number;
    maxTenureMonths: number;
    minInterestRate: number;
    maxInterestRate: number;
    processingFeeType: "FIXED" | "PERCENTAGE";
    processingFeeValue: number;
  },
  ctx: z.RefinementCtx
) => {
  if (data.minAmount > data.maxAmount) {
    ctx.addIssue({
      code: "custom",
      path: ["minAmount"],
      message: "Minimum loan amount cannot exceed maximum loan amount.",
    });
  }

  if (data.minTenureMonths > data.maxTenureMonths) {
    ctx.addIssue({
      code: "custom",
      path: ["minTenureMonths"],
      message: "Minimum tenure cannot exceed maximum tenure.",
    });
  }

  if (data.minInterestRate > data.maxInterestRate) {
    ctx.addIssue({
      code: "custom",
      path: ["minInterestRate"],
      message: "Minimum interest rate cannot exceed maximum interest rate.",
    });
  }

  if (
    data.processingFeeType === "PERCENTAGE" &&
    data.processingFeeValue > 100
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["processingFeeValue"],
      message: "Percentage processing fee cannot exceed 100%.",
    });
  }
};

// CREATE PRODUCT
export const createLoanProductSchema = z
  .object({
    ...loanProductFields,
    description: loanProductFields.description.default(""),
  })
  .strict()
  .superRefine(validateLoanProductRules);

// UPDATE PRODUCT
export const updateLoanProductSchema = z
  .object(loanProductFields)
  .partial()
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.processingFeeType === "PERCENTAGE" &&
      data.processingFeeValue !== undefined &&
      data.processingFeeValue > 100
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["processingFeeValue"],
        message: "Percentage processing fee cannot exceed 100.",
      });
    }

    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "At least one field must be provided.",
      });
    }
  });

// PRODUCT ID
export const loanProductParamsSchema = z.object({
  productId: objectIdSchema,
});

// LIST / SEARCH / FILTER
export const listLoanProductsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),

  limit: z.coerce.number().int().positive().max(100).default(10),

  search: z.string().trim().max(100).optional(),

  category: z.enum(LOAN_CATEGORIES).optional(),

  status: z.enum(LOAN_PRODUCT_STATUSES).optional(),
});

// UPDATE PRODUCT STATUS

export const updateLoanProductStatusSchema = z.object({
  status: z.enum(LOAN_PRODUCT_STATUSES).refine(
    (status) => status !== "ARCHIVED",
    "Use the archive endpoint to archive a loan product."
  ),
}).strict();


export type CreateLoanProductInput = z.infer<
  typeof createLoanProductSchema
>;

export type UpdateLoanProductInput = z.infer<
  typeof updateLoanProductSchema
>;

export type ListLoanProductsQuery = z.infer<
  typeof listLoanProductsSchema
>;

export const archiveLoanProductSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Archive reason must contain at least 5 characters.")
    .max(500, "Archive reason cannot exceed 500 characters."),
}).strict();
