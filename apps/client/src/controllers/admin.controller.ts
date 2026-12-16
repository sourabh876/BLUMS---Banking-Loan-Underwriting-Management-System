import { apiRequest } from "./api.client.js";
import type { AuthUser, UserRole } from "../models/auth.model.js";
import type { AuditLogItem, NotificationItem } from "../models/underwriting.model.js";

export const adminController = {
  listUsers: async (params?: { role?: string; status?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.role) query.set("role", params.role);
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    const res = await apiRequest<{ users: AuthUser[] }>(`/admin/users${suffix}`);
    return res.data.users;
  },

  createStaffUser: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role: Exclude<UserRole, "CUSTOMER" | "SUPER_ADMIN">;
  }) =>
    apiRequest<{ user: AuthUser }>("/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateUserStatus: (userId: string, status: "ACTIVE" | "INACTIVE", reason: string) =>
    apiRequest<unknown>(`/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    }),

  archiveUser: (userId: string, reason: string) =>
    apiRequest<unknown>(`/admin/users/${userId}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),

  restoreUser: (userId: string, reason: string) =>
    apiRequest<unknown>(`/admin/users/${userId}/restore`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),

  listAuditLogs: async (params?: { page?: number; limit?: number; action?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.action) query.set("action", params.action);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    const res = await apiRequest<{ logs: AuditLogItem[] }>(`/admin/audit-logs${suffix}`);
    return res.data.logs;
  },
};

export const notificationController = {
  list: async () => {
    const res = await apiRequest<{
      notifications: NotificationItem[];
      unreadCount: number;
    }>("/notifications");
    return res.data;
  },

  markRead: (notificationId: string) =>
    apiRequest<unknown>(`/notifications/${notificationId}/read`, {
      method: "PATCH",
    }),

  markAllRead: () =>
    apiRequest<unknown>("/notifications/read-all", {
      method: "PATCH",
    }),
};
