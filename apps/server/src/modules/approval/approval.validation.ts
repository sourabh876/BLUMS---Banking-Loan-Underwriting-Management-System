import { z } from "zod";

export {
  approvalInputSchema,
  approvalDecisionSchema,
  approvalIdParamsSchema,
  approvalApplicationParamsSchema,
  approvalQuerySchema,
} from "@blums/shared";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid MongoDB ObjectId");

export const approvalAssignmentSchema = z.strictObject({
  assignedTo: objectIdSchema,
});

export const approvalReviewSchema = z.strictObject({
  remarks: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .optional(),
});

export type ApprovalAssignmentInput = z.infer<
  typeof approvalAssignmentSchema
>;

export type ApprovalReviewInput = z.infer<
  typeof approvalReviewSchema
>;