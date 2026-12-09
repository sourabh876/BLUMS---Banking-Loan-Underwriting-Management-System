import { z } from "zod";

export const registerSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "First name must contain at least 2 characters")
    .max(50),

  lastName: z
    .string()
    .trim()
    .min(2, "Last name must contain at least 2 characters")
    .max(50),

  email: z
    .string()
    .trim()
    .email("Please provide a valid email address")
    .toLowerCase(),

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password is too long"),
});

export const verifyEmailSchema = z.object({
  email: z.string().trim().email().toLowerCase(),

  otp: z
    .string()
    .regex(/^\d{6}$/, "OTP must contain exactly 6 digits"),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please provide a valid email")
    .toLowerCase(),

  password: z
    .string()
    .min(1, "Password is required")
    .max(72, "Password is too long"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please provide a valid email").toLowerCase(),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().email("Please provide a valid email").toLowerCase(),

  otp: z.string().regex(
    /^\d{6}$/,
    "OTP must contain exactly 6 digits"
  ),

  newPassword: z.string()
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password is too long"),
});

export const resendVerificationSchema = z.object({
  email: z.string()
    .trim()
    .email("Please provide a valid email address")
    .toLowerCase(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string()
    .min(1, "Current password is required")
    .max(72, "Password is too long"),

  newPassword: z.string()
    .min(8, "New password must contain at least 8 characters")
    .max(72, "Password is too long"),
}).refine(
  (data) => data.currentPassword !== data.newPassword,
  {
    message: "New password must be different from current password",
    path: ["newPassword"],
  }
);

export type RegisterInput = z.infer<typeof registerSchema>;