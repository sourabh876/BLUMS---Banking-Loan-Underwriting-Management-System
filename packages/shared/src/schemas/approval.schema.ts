import { z } from "zod";
import { ApprovalStatus } from "../enums/approval-status.enum.js";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid MongoDB ObjectId");

export const approvalInputSchema = z.strictObject({
  applicationId: objectIdSchema,
});

export const approvalDecisionSchema = z
  .strictObject({
    decision: z.enum([
      ApprovalStatus.APPROVED,
      ApprovalStatus.REJECTED,
      ApprovalStatus.ON_HOLD,
    ]),

    remarks: z.string().trim().min(1).max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision !== ApprovalStatus.APPROVED &&
      !data.remarks
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["remarks"],
        message: "Remarks are required for rejection or hold",
      });
    }
  });

export const approvalIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const approvalApplicationParamsSchema = z.object({
  applicationId: objectIdSchema,
});

export const approvalQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(10),

  status: z.enum(ApprovalStatus).optional(),
});

export type ApprovalQuery = z.infer<typeof approvalQuerySchema>;