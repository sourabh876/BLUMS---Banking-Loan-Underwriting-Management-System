import { z } from "zod";

export const updateProfileSchema = z.object({
  firstName: z.string()
    .trim()
    .min(2, "First name must contain at least 2 characters")
    .max(50, "First name cannot exceed 50 characters")
    .optional(),

  lastName: z.string()
    .trim()
    .min(2, "Last name must contain at least 2 characters")
    .max(50, "Last name cannot exceed 50 characters")
    .optional(),
}).refine(
  (data) => data.firstName !== undefined || data.lastName !== undefined,
  {
    message: "At least one profile field must be provided",
  }
);

export const requestEmailChangeSchema = z.object({
  newEmail: z.string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Please provide a valid email address")),
});

export const verifyEmailChangeSchema = z.object({
  otp: z.string().regex(
    /^\d{6}$/,
    "OTP must contain exactly 6 digits"
  ),
});