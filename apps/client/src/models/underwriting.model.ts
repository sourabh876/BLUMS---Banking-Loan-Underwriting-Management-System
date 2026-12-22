export interface FinancialAssessmentInput {
  income: {
    employmentType: "SALARIED" | "SELF_EMPLOYED" | "BUSINESS" | "FREELANCER";
    grossMonthlyIncome: number;
    netMonthlyIncome: number;
    otherMonthlyIncome: number;
    declaredMonthlyIncome: number;
    employmentDurationMonths: number;
  };
  expenses: {
    householdExpenses: number;
    rent: number;
    utilityExpenses: number;
    educationExpenses: number;
    medicalExpenses: number;
    otherExpenses: number;
  };
  assets: {
    bankBalance: number;
    fixedDeposits: number;
    investments: number;
    propertyValue: number;
    vehicleValue: number;
    otherAssets: number;
  };
  liabilities: {
    existingLoans: Array<{
      loanType: string;
      lenderName: string;
      outstandingAmount: number;
      monthlyEMI: number;
      remainingTenureMonths: number;
    }>;
    creditCardOutstanding: number;
    creditCardMonthlyPayment: number;
    otherLiabilities: number;
    otherMonthlyDebtPayments: number;
  };
  proposedEMI: number;
}

export interface FinancialAssessmentRecord {
  id: string;
  applicationId: string;
  metrics?: {
    totalMonthlyIncome: number;
    totalMonthlyExpenses: number;
    totalExistingEMI: number;
    disposableIncome: number;
    netWorth: number;
    foir: number;
    dti: number;
  };
  flags?: Array<{ code: string; message: string; severity: string }>;
  updatedAt: string;
}

export interface EligibilityRecord {
  id: string;
  applicationId: string;
  status: string;
  metrics?: {
    requestedEMI?: number;
    projectedFOIR?: number;
    recommendedLoanAmount?: number;
  };
  calculatedAt: string;
}

export interface RiskRecord {
  id: string;
  applicationId: string;
  riskGrade: string;
  requiresManualReview: boolean;
  indicators?: Record<string, unknown>;
  evaluatedAt: string;
}

export interface ApprovalRecord {
  _id: string;
  applicationId: string;
  status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "ON_HOLD";
  initiatedBy: string;
  assignedTo?: string;
  history: Array<{
    fromStatus: string;
    toStatus: string;
    remarks?: string;
    performedAt: string;
  }>;
  createdAt: string;
}

export interface ReportRecord {
  _id: string;
  reportType: string;
  applicationId?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  _id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string | null;
  performedBy?: { firstName: string; lastName: string; email: string; role: string };
  createdAt: string;
}
