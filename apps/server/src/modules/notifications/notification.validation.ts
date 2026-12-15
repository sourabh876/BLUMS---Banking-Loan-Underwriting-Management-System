import { z } from "zod";

const objectIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid notification ID.");

export const listNotificationsSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    unreadOnly: z
        .enum(["true", "false"])
        .default("false")
        .transform((value) => value === "true"),
}).strict();

export const notificationParamsSchema = z.object({
    notificationId: objectIdSchema,
}).strict();

export type ListNotificationsInput = z.infer<
    typeof listNotificationsSchema
>;