export const USER_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "LOAN_OFFICER",
  "UNDERWRITER",
  "APPROVER",
  "CUSTOMER",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "ARCHIVED",
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}