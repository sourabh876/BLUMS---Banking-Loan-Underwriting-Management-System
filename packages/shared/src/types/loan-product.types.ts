export const LOAN_PRODUCT_STATUSES = [
  "DRAFT",
  "ACTIVE",
  "INACTIVE",
  "ARCHIVED",
] as const;

export type LoanProductStatus =
  (typeof LOAN_PRODUCT_STATUSES)[number];

export const LOAN_CATEGORIES = [
  "HOME",
  "PERSONAL",
  "VEHICLE",
  "BUSINESS",
  "EDUCATION",
  "GOLD",
] as const;

export type LoanCategory =
  (typeof LOAN_CATEGORIES)[number];

export const INTEREST_TYPES = [
  "FIXED",
  "FLOATING",
] as const;

export type InterestType =
  (typeof INTEREST_TYPES)[number];

export const PROCESSING_FEE_TYPES = [
  "FIXED",
  "PERCENTAGE",
] as const;

export type ProcessingFeeType =
  (typeof PROCESSING_FEE_TYPES)[number];