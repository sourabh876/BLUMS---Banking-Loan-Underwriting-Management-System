
/**
 * BLUMS - Financial Assessment Types
 * Part B: Decision & Analytics
 */

export type EmploymentType =
  | "SALARIED"
  | "SELF_EMPLOYED"
  | "BUSINESS_OWNER"
  | "RETIRED"
  | "OTHER";

export type FinancialAssessmentStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REQUIRES_REVIEW";

export interface ExistingLoan {
  loanType: string;
  lenderName: string;
  outstandingAmount: number;
  monthlyEMI: number;
  remainingTenureMonths: number;
}

export interface IncomeDetails {
  employmentType: EmploymentType;
  grossMonthlyIncome: number;
  netMonthlyIncome: number;
  otherMonthlyIncome: number;
  declaredMonthlyIncome?: number;
  employmentDurationMonths: number;
}

export interface ExpenseDetails {
  householdExpenses: number;
  rent: number;
  utilityExpenses: number;
  educationExpenses: number;
  medicalExpenses: number;
  otherExpenses: number;
}

export interface AssetDetails {
  bankBalance: number;
  fixedDeposits: number;
  investments: number;
  propertyValue: number;
  vehicleValue: number;
  otherAssets: number;
}

export interface LiabilityDetails {
  existingLoans: ExistingLoan[];
  creditCardOutstanding: number;
  creditCardMonthlyPayment: number;
  otherLiabilities: number;
  otherMonthlyDebtPayments: number;
}

export interface FinancialAssessmentInput {
  applicationId: string;
  income: IncomeDetails;
  expenses: ExpenseDetails;
  assets: AssetDetails;
  liabilities: LiabilityDetails;
  proposedEMI: number;
}

export interface FinancialAssessmentMetrics {
  totalMonthlyIncome: number;
  totalMonthlyExpenses: number;
  totalExistingEMI: number;
  totalMonthlyDebtPayments: number;
  totalMonthlyObligations: number;
  disposableIncome: number;
  foir: number;
  dti: number;
  savingsRatio: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}

export interface FinancialAssessmentFlag {
  code: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
}

export interface FinancialAssessmentResult {
  applicationId: string;
  metrics: FinancialAssessmentMetrics;
  status: FinancialAssessmentStatus;
  flags: FinancialAssessmentFlag[];
  remarks?: string;
}

export interface FinancialAssessment
  extends FinancialAssessmentInput,
    FinancialAssessmentResult {
  id: string;
  assessedBy: string;
  assessedAt: string;
  createdAt: string;
  updatedAt: string;
}
