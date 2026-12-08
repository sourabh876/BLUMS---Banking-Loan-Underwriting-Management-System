import type { RiskGrade } from "../enums/risk-grade.enum.js";

import type {
  FinancialAssessmentMetrics,
  FinancialAssessmentStatus,
  FinancialAssessmentFlag,
} from "./assessment.types.js";

import type {
  EligibilityMetrics,
  EligibilityStatus,
} from "./eligibility.types.js";

export type RiskRecommendation =
  | "RECOMMEND_APPROVAL"
  | "MANUAL_REVIEW"
  | "RECOMMEND_REJECTION";

export interface RiskApplicantDetails {
  creditScore: number | null;
  employmentDurationMonths: number;
}

export type RiskFinancialDetails = Pick<
  FinancialAssessmentMetrics,
  "totalMonthlyIncome" | "netWorth"
>;

export type RiskEligibilityDetails = Pick<
  EligibilityMetrics,
  "projectedFOIR" | "requestedEMI" | "residualIncomeAfterEMI"
>;

export interface RiskPolicy {
  minCreditScore: number;
  maxFOIR: number;
  minEmploymentDurationMonths: number;
  minResidualIncome: number;
  lowRiskMinScore: number;
  mediumRiskMinScore: number;
}

export interface RiskEvaluationInput {
  applicationId: string;
  applicant: RiskApplicantDetails;
  financials: RiskFinancialDetails;
  financialAssessmentStatus: FinancialAssessmentStatus;
  financialAssessmentFlags: FinancialAssessmentFlag[];
  eligibility: RiskEligibilityDetails;
  eligibilityStatus: EligibilityStatus;
  policy: RiskPolicy;
}

export interface RiskScoreBreakdown {
  creditScore: number;
  foirScore: number;
  employmentScore: number;
  repaymentCapacityScore: number;
  netWorthScore: number;
  totalScore: number;
}

export interface RiskReason {
  code: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
}

export interface RiskEvaluationResult {
  applicationId: string;
  scoreBreakdown: RiskScoreBreakdown;
  riskGrade: RiskGrade;
  recommendation: RiskRecommendation;
  reasons: RiskReason[];
  remarks?: string;
}

export interface RiskEvaluation
  extends RiskEvaluationInput, RiskEvaluationResult {
  id: string;
  financialAssessmentId: string;
  eligibilityId: string;
  evaluatedBy: string;
  evaluatedAt: string;
  createdAt: string;
  updatedAt: string;
}