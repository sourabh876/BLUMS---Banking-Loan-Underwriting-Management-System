export type LoanCategory =
  | "HOME"
  | "PERSONAL"
  | "VEHICLE"
  | "BUSINESS"
  | "EDUCATION"
  | "GOLD";

export type LoanProductStatus = "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
export type InterestType = "FIXED" | "FLOATING";
export type ProcessingFeeType = "FIXED" | "PERCENTAGE";

export interface LoanProduct {
  _id: string;
  name: string;
  code: string;
  category: LoanCategory;
  description: string;
  minAmount: number;
  maxAmount: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  interestType: InterestType;
  minInterestRate: number;
  maxInterestRate: number;
  processingFeeType: ProcessingFeeType;
  processingFeeValue: number;
  status: LoanProductStatus;
  createdAt: string;
}

export interface CreateLoanProductPayload {
  name: string;
  code: string;
  category: LoanCategory;
  description: string;
  minAmount: number;
  maxAmount: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  interestType: InterestType;
  minInterestRate: number;
  maxInterestRate: number;
  processingFeeType: ProcessingFeeType;
  processingFeeValue: number;
}

export const PUBLIC_PRODUCT_SHOWCASE: Array<{
  category: LoanCategory;
  title: string;
  rate: string;
  amountRange: string;
  tenure: string;
  summary: string;
}> = [
  {
    category: "HOME",
    title: "Home Advantage Mortgage",
    rate: "7.9% – 10.5% p.a.",
    amountRange: "₹5,00,000 – ₹5,00,00,000",
    tenure: "Up to 30 Years",
    summary: "Long-tenure housing finance with transparent processing and flexible prepayment.",
  },
  {
    category: "PERSONAL",
    title: "Personal Flex Loan",
    rate: "9.5% – 14.5% p.a.",
    amountRange: "₹25,000 – ₹25,00,000",
    tenure: "6 – 60 Months",
    summary: "Unsecured instant personal credit for medical, travel, or home upgrades.",
  },
  {
    category: "BUSINESS",
    title: "SME Growth Capital",
    rate: "10.0% – 15.0% p.a.",
    amountRange: "₹1,00,000 – ₹1,00,00,000",
    tenure: "12 – 84 Months",
    summary: "Working capital and equipment expansion backed by fast underwriting.",
  },
  {
    category: "VEHICLE",
    title: "DriveSmart Auto Loan",
    rate: "8.4% – 11.8% p.a.",
    amountRange: "₹1,00,000 – ₹75,00,000",
    tenure: "12 – 84 Months",
    summary: "Fixed-rate financing for new and certified pre-owned vehicles.",
  },
];
