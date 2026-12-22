
import { z } from "zod";
import { USER_ROLES, USER_STATUSES } from "@blums/shared";


export const updateUserStatusSchema = z.object({
  status: z.enum(USER_STATUSES).refine(
    (status) => status !== "ARCHIVED",
    "Use the archive endpoint to archive a user."
  ),
});


export const updateUserRoleSchema = z.object({
  role: z.enum(USER_ROLES).refine(
    (role) => role !== "CUSTOMER" && role !== "SUPER_ADMIN",
    "This role cannot be assigned through role management."
  ),
});

export const archiveUserSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});


export const restoreUserSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});


export type UpdateUserStatusInput = z.infer<
  typeof updateUserStatusSchema
>;

export type UpdateUserRoleInput = z.infer<
  typeof updateUserRoleSchema
>;
