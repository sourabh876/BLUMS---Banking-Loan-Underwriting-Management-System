
import { z } from "zod";

import {
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
} from "@blums/shared";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID.");


export const uploadDocumentSchema = z
  .object({
    documentType: z.enum(DOCUMENT_TYPES),

    replacesDocumentId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid document ID.")
      .optional(),
  })
  .strict();


export const documentParamsSchema = z
  .object({
    documentId: objectIdSchema,
  })
  .strict();

export const applicationDocumentParamsSchema = z
  .object({
    applicationId: objectIdSchema,
  })
  .strict();

export const verifyDocumentSchema = z
  .object({
    remarks: z.string().trim().max(1000).optional(),
  })
  .strict();

export const rejectDocumentSchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .min(5, "Rejection reason must contain at least 5 characters.")
      .max(1000),
  })
  .strict();

export const listDocumentsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    documentType: z.enum(DOCUMENT_TYPES).optional(),
    verificationStatus: z
      .enum(DOCUMENT_VERIFICATION_STATUSES)
      .optional(),
  })
  .strict();

export type VerifyDocumentInput = z.infer<
  typeof verifyDocumentSchema
>;

export type RejectDocumentInput = z.infer<
  typeof rejectDocumentSchema
>;
