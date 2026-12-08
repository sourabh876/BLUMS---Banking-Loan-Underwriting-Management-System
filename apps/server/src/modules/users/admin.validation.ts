import { z } from "zod";
import { USER_ROLES } from "@blums/shared";

export const createStaffUserSchema = z.object({
  firstName: z.string()
    .trim()
    .min(2)
    .max(50),

  lastName: z.string()
    .trim()
    .min(2)
    .max(50),

  email: z.string()
    .trim()
    .toLowerCase()
    .pipe(z.email()),

  password: z.string()
    .min(12, "Initial password must contain at least 12 characters")
    .max(72, "Password is too long"),

  role: z.enum(USER_ROLES).refine(
    (role) => role !== "CUSTOMER" && role !== "SUPER_ADMIN",
    "This role cannot be assigned through staff creation"
  ),
});