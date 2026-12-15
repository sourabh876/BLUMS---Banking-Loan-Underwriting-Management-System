
export const AUDIT_TARGET_TYPES = [
  "USER",
  "LOAN_PRODUCT",
  "LOAN_APPLICATION",
  "DOCUMENT",
] as const;

export type AuditTargetType =
  (typeof AUDIT_TARGET_TYPES)[number];

export const AUDIT_ACTIONS = [
  // User management
  "STAFF_USER_CREATED",
  "USER_ARCHIVED",
  "USER_RESTORED",
  "USER_STATUS_UPDATED",
  "USER_ROLE_UPDATED",

  // Loan product management
  "LOAN_PRODUCT_CREATED",
  "LOAN_PRODUCT_UPDATED",
  "LOAN_PRODUCT_STATUS_UPDATED",
  "LOAN_PRODUCT_ARCHIVED",

  //Loan application management 
  "LOAN_APPLICATION_CREATED",
  "LOAN_APPLICATION_UPDATED",
  "LOAN_APPLICATION_SUBMITTED",

  //Loan application assigned
  "LOAN_APPLICATION_ASSIGNED",
  "LOAN_APPLICATION_REVIEWED",
  "LOAN_APPLICATION_MORE_INFO_REQUESTED",

  //Document audit actions
  "DOCUMENT_UPLOADED",
  "DOCUMENT_VERIFIED",
  "DOCUMENT_REJECTED",
] as const;

export type AuditAction =
  (typeof AUDIT_ACTIONS)[number];
