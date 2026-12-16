import { apiRequest } from "./api.client.js";
import type {
  AuthUser,
  LoginCredentials,
  RegisterPayload,
} from "../models/auth.model.js";

export const authController = {
  register: (payload: RegisterPayload) =>
    apiRequest<{ user?: AuthUser }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyEmail: (email: string, otp: string) =>
    apiRequest<unknown>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ email, otp }),
    }),

  resendVerification: (email: string) =>
    apiRequest<unknown>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  login: async (credentials: LoginCredentials): Promise<AuthUser> => {
    const res = await apiRequest<{ user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    return res.data.user;
  },

  logout: () =>
    apiRequest<unknown>("/auth/logout", {
      method: "POST",
    }),

  getCurrentUser: async (): Promise<AuthUser> => {
    const res = await apiRequest<{ user: AuthUser }>("/auth/me");
    return res.data.user;
  },

  forgotPassword: (email: string) =>
    apiRequest<unknown>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (email: string, otp: string, newPassword: string) =>
    apiRequest<unknown>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, otp, newPassword }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<unknown>("/auth/change-password", {
      method: "PATCH",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  updateProfile: (payload: { firstName?: string; lastName?: string }) =>
    apiRequest<{ user: AuthUser }>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  requestEmailChange: (newEmail: string) =>
    apiRequest<unknown>("/auth/profile/change-email/request", {
      method: "POST",
      body: JSON.stringify({ newEmail }),
    }),

  verifyEmailChange: (otp: string) =>
    apiRequest<unknown>("/auth/profile/change-email/verify", {
      method: "POST",
      body: JSON.stringify({ otp }),
    }),
};
