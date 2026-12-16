export type UserRole =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "LOAN_OFFICER"
  | "UNDERWRITER"
  | "APPROVER"
  | "CUSTOMER";

export type UserStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

export interface AuthUser {
  id: string;
  _id?: string;
  firstName?: string;
  lastName?: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  isEmailVerified?: boolean;
  createdAt?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export const STAFF_ROLES: UserRole[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "LOAN_OFFICER",
  "UNDERWRITER",
  "APPROVER",
];

export const isStaffRole = (role?: UserRole): boolean =>
  Boolean(role && STAFF_ROLES.includes(role));
