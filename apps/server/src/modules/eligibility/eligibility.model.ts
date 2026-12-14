/**
 * BLUMS - Loan Eligibility Model
 * Part B: Decision & Analytics
 */

import { Schema, model, Types } from "mongoose";

import type {
  Eligibility,
  EligibilityApplicantDetails,
  LoanEligibilityRequest,
  EligibilityFinancialDetails,
  EligibilityPolicy,
  EligibilityMetrics,
  EligibilityReason,
} from "@blums/shared";

// 1. Database document interface

export interface EligibilityDocument
  extends Omit<
    Eligibility,
    | "id"
    | "applicationId"
    | "financialAssessmentId"
    | "calculatedBy"
    | "calculatedAt"
    | "createdAt"
    | "updatedAt"
  > {
  applicationId: Types.ObjectId;
  financialAssessmentId: Types.ObjectId;
  calculatedBy: Types.ObjectId;

  calculatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// 2. Reusable schema helpers

const requiredNumber = {
  type: Number,
  required: true,
  validate: {
    validator: Number.isFinite,
    message: "Value must be a finite number",
  },
};

const nonNegativeNumber = {
  ...requiredNumber,
  min: 0,
};

const percentageNumber = {
  ...nonNegativeNumber,
  max: 100,
};

const positiveNumber = {
  ...requiredNumber,
  validate: {
    validator: (value: number): boolean =>
      Number.isFinite(value) && value > 0,
    message: "Value must be greater than zero",
  },
};

const nonNegativeInteger = {
  ...nonNegativeNumber,
  validate: {
    validator: Number.isSafeInteger,
    message: "Value must be a valid integer",
  },
};

const positiveInteger = {
  ...nonNegativeInteger,
  min: 1,
};

const nullableFOIR = {
  type: Number,
  default: null,
  min: 0,
  validate: {
    validator: (value: number | null): boolean =>
      value === null || Number.isFinite(value),
    message: "Invalid FOIR value",
  },
};

// 3. Applicant details schema

const applicantSchema =
  new Schema<EligibilityApplicantDetails>(
    {
      employmentDurationMonths: nonNegativeInteger,
    },
    { _id: false },
  );

// 4. Loan request schema

const loanSchema =
  new Schema<LoanEligibilityRequest>(
    {
      loanType: {
        type: String,
        required: true,
        trim: true,
      },

      requestedAmount: positiveNumber,

      annualInterestRate: percentageNumber,

      tenureMonths: positiveInteger,
    },
    { _id: false },
  );

// 5. Financial details schema

const financialSchema =
  new Schema<EligibilityFinancialDetails>(
    {
      totalMonthlyIncome: nonNegativeNumber,

      totalMonthlyExpenses: nonNegativeNumber,

      totalMonthlyDebtPayments: nonNegativeNumber,
    },
    { _id: false },
  );

// 6. Loan product policy snapshot

const policySchema =
  new Schema<EligibilityPolicy>(
    {
      minLoanAmount: positiveNumber,

      maxLoanAmount: positiveNumber,

      minTenureMonths: positiveInteger,

      maxTenureMonths: positiveInteger,
    },
    { _id: false },
  );

// 7. Calculated eligibility metrics

const metricsSchema =
  new Schema<EligibilityMetrics>(
    {
      totalMonthlyIncome: nonNegativeNumber,

      totalMonthlyExpenses: nonNegativeNumber,

      existingMonthlyDebt: nonNegativeNumber,

      disposableIncome: requiredNumber,

      currentFOIR: nullableFOIR,

      projectedFOIR: nullableFOIR,

      maxEMIByDisposableIncome: nonNegativeNumber,

      maxEligibleEMI: nonNegativeNumber,

      requestedEMI: nonNegativeNumber,

      maxAffordableLoanAmount: nonNegativeNumber,

      maxEligibleLoanAmount: nonNegativeNumber,

      recommendedLoanAmount: nonNegativeNumber,

      residualIncomeAfterEMI: requiredNumber,

      totalRepaymentAmount: nonNegativeNumber,

      totalInterestPayable: nonNegativeNumber,
    },
    { _id: false },
  );

// 8. Eligibility reason schema

const reasonSchema =
  new Schema<EligibilityReason>(
    {
      code: {
        type: String,
        required: true,
        trim: true,
      },

      message: {
        type: String,
        required: true,
        trim: true,
      },

      severity: {
        type: String,
        enum: ["INFO", "WARNING", "CRITICAL"],
        required: true,
      },
    },
    { _id: false },
  );

// 9. Main eligibility schema

const eligibilitySchema =
  new Schema<EligibilityDocument>(
    {
      applicationId: {
        type: Schema.Types.ObjectId,
        ref: "LoanApplication",
        required: true,
        immutable: true,
      },

      financialAssessmentId: {
        type: Schema.Types.ObjectId,
        ref: "FinancialAssessment",
        required: true,
        immutable: true,
      },

      applicant: {
        type: applicantSchema,
        required: true,
      },

      loan: {
        type: loanSchema,
        required: true,
      },

      financials: {
        type: financialSchema,
        required: true,
      },

      policy: {
        type: policySchema,
        required: true,
      },

      status: {
        type: String,
        enum: [
          "ELIGIBLE",
          "CONDITIONALLY_ELIGIBLE",
          "NOT_ELIGIBLE",
        ],
        required: true,
      },

      metrics: {
        type: metricsSchema,
        required: true,
      },

      reasons: {
        type: [reasonSchema],
        required: true,
        default: [],
      },

      remarks: {
        type: String,
        trim: true,
      },

      calculatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        immutable: true,
      },

      calculatedAt: {
        type: Date,
        required: true,
        default: Date.now,
        immutable: true,
      },
    },
    {
      timestamps: true,
      collection: "eligibilities",
      strict: "throw",
    },
  );

// 10. Database indexes

eligibilitySchema.index({
  applicationId: 1,
  calculatedAt: -1,
});

eligibilitySchema.index({
  financialAssessmentId: 1,
  calculatedAt: -1,
});

eligibilitySchema.index({
  status: 1,
  calculatedAt: -1,
});

eligibilitySchema.index({
  calculatedBy: 1,
  calculatedAt: -1,
});

// 11. Export eligibility model

export const EligibilityModel =
  model<EligibilityDocument>(
    "Eligibility",
    eligibilitySchema,
  );