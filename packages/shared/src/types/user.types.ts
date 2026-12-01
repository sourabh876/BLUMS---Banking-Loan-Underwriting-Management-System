export type UserRole =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "LOAN_OFFICER"
  | "UNDERWRITER"
  | "APPROVER"
  | "CUSTOMER";

export type UserStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "SUSPENDED";

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
}