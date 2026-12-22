
import { z } from "zod";
import { AUDIT_ACTIONS } from "@blums/shared";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ID.");

export const listAuditLogsSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),

    limit: z.coerce.number().int().positive().max(100).default(10),

    action: z.enum(AUDIT_ACTIONS).optional(),

    targetUser: objectIdSchema.optional(),

    performedBy: objectIdSchema.optional(),

    fromDate: z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "Invalid start date.",
      })
      .optional(),

    toDate: z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "Invalid end date.",
      })
      .optional(),
  })
  .refine(
    (data) =>
      !data.fromDate ||
      !data.toDate ||
      new Date(data.fromDate) <= new Date(data.toDate),
    {
      message: "Start date cannot be later than end date.",
      path: ["fromDate"],
    }
  );

export const userAuditLogsParamsSchema = z.object({
  userId: objectIdSchema,
});

export type ListAuditLogsQuery = z.infer<
  typeof listAuditLogsSchema
>;
