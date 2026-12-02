
/**
 * BLUMS - Financial Assessment Model
 * Part B: Decision & Analytics
 */

import { Schema, model, type HydratedDocument } from "mongoose";

import type {
  ExistingLoan,
  IncomeDetails,
  ExpenseDetails,
  AssetDetails,
  LiabilityDetails,
  FinancialAssessmentInput,
  FinancialAssessmentMetrics,
  FinancialAssessmentFlag,
  FinancialAssessmentStatus,
} from "@blums/shared";

// Database record interface
export interface FinancialAssessmentRecord
  extends FinancialAssessmentInput {
  metrics: FinancialAssessmentMetrics;
  status: FinancialAssessmentStatus;
  flags: FinancialAssessmentFlag[];
  assessedBy: string;
  remarks?: string;
  assessedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type FinancialAssessmentDocument =
  HydratedDocument<FinancialAssessmentRecord>;

// Reusable field definitions
const moneyField = {
  type: Number,
  required: true,
  min: 0,
  validate: Number.isFinite,
} as const;

const signedNumberField = {
  type: Number,
  required: true,
  validate: Number.isFinite,
} as const;

const monthsField = {
  type: Number,
  required: true,
  min: 0,
  validate: Number.isInteger,
} as const;

const requiredString = {
  type: String,
  required: true,
  trim: true,
} as const;

const nestedOptions = {
  _id: false,
  id: false,
} as const;

// 1. Existing loan schema
const existingLoanSchema = new Schema<ExistingLoan>(
  {
    loanType: requiredString,
    lenderName: requiredString,
    outstandingAmount: moneyField,
    monthlyEMI: moneyField,
    remainingTenureMonths: monthsField,
  },
  nestedOptions,
);

// 2. Income schema
const incomeSchema = new Schema<IncomeDetails>(
  {
    employmentType: {
      type: String,
      required: true,
      enum: [
        "SALARIED",
        "SELF_EMPLOYED",
        "BUSINESS_OWNER",
        "RETIRED",
        "OTHER",
      ],
    },

    grossMonthlyIncome: {
      ...moneyField,
      validate: {
        validator: (value: number) =>
          Number.isFinite(value) && value > 0,
        message: "Gross monthly income must be positive",
      },
    },

    netMonthlyIncome: moneyField,
    otherMonthlyIncome: moneyField,

    declaredMonthlyIncome: {
      type: Number,
      min: 0,
      validate: Number.isFinite,
    },

    employmentDurationMonths: monthsField,
  },
  nestedOptions,
);

// 3. Expense schema
const expenseSchema = new Schema<ExpenseDetails>(
  {
    householdExpenses: moneyField,
    rent: moneyField,
    utilityExpenses: moneyField,
    educationExpenses: moneyField,
    medicalExpenses: moneyField,
    otherExpenses: moneyField,
  },
  nestedOptions,
);

// 4. Asset schema
const assetSchema = new Schema<AssetDetails>(
  {
    bankBalance: moneyField,
    fixedDeposits: moneyField,
    investments: moneyField,
    propertyValue: moneyField,
    vehicleValue: moneyField,
    otherAssets: moneyField,
  },
  nestedOptions,
);

// 5. Liability schema
const liabilitySchema = new Schema<LiabilityDetails>(
  {
    existingLoans: {
      type: [existingLoanSchema],
      default: [],
    },

    creditCardOutstanding: moneyField,
    creditCardMonthlyPayment: moneyField,
    otherLiabilities: moneyField,
    otherMonthlyDebtPayments: moneyField,
  },
  nestedOptions,
);

// 6. Financial metrics schema
const metricsSchema = new Schema<FinancialAssessmentMetrics>(
  {
    totalMonthlyIncome: moneyField,
    totalMonthlyExpenses: moneyField,
    totalExistingEMI: moneyField,
    totalMonthlyDebtPayments: moneyField,
    totalMonthlyObligations: moneyField,

    disposableIncome: signedNumberField,

    foir: moneyField,
    dti: moneyField,
    savingsRatio: signedNumberField,

    totalAssets: moneyField,
    totalLiabilities: moneyField,
    netWorth: signedNumberField,
  },
  nestedOptions,
);

// 7. Financial review flag schema
const flagSchema = new Schema<FinancialAssessmentFlag>(
  {
    code: requiredString,
    message: requiredString,

    severity: {
      type: String,
      required: true,
      enum: ["INFO", "WARNING", "CRITICAL"],
    },
  },
  nestedOptions,
);

// 8. Main financial assessment schema
const financialAssessmentSchema =
  new Schema<FinancialAssessmentRecord>(
    {
      applicationId: requiredString,

      income: {
        type: incomeSchema,
        required: true,
      },

      expenses: {
        type: expenseSchema,
        required: true,
      },

      assets: {
        type: assetSchema,
        required: true,
      },

      liabilities: {
        type: liabilitySchema,
        required: true,
      },

      proposedEMI: moneyField,

      metrics: {
        type: metricsSchema,
        required: true,
      },

      status: {
        type: String,
        required: true,
        enum: [
          "PENDING",
          "IN_PROGRESS",
          "COMPLETED",
          "REQUIRES_REVIEW",
        ],
      },

      flags: {
        type: [flagSchema],
        default: [],
      },

      assessedBy: requiredString,

      remarks: {
        type: String,
        trim: true,
        maxlength: 2000,
      },

      assessedAt: {
        type: Date,
        required: true,
        default: Date.now,
      },
    },
    {
      timestamps: true,
      collection: "financial_assessments",
      strict: true,

      toJSON: {
        virtuals: true,
        versionKey: false,
      },
    },
  );

// 9. Cross-field income validation
financialAssessmentSchema.pre("validate", function () {
  if (!this.income) return;

  const {
    grossMonthlyIncome,
    netMonthlyIncome,
    otherMonthlyIncome,
  } = this.income;

  if (netMonthlyIncome > grossMonthlyIncome) {
    this.invalidate(
      "income.netMonthlyIncome",
      "Net income cannot exceed gross income",
    );
  }

  if (netMonthlyIncome + otherMonthlyIncome <= 0) {
    this.invalidate(
      "income.netMonthlyIncome",
      "Total monthly income must be greater than zero",
    );
  }
});

// 10. Database indexes
financialAssessmentSchema.index(
  { applicationId: 1 },
  { unique: true },
);

financialAssessmentSchema.index({
  status: 1,
  assessedAt: -1,
});

financialAssessmentSchema.index({
  assessedBy: 1,
  assessedAt: -1,
});

// 11. Model export
export const FinancialAssessmentModel =
  model<FinancialAssessmentRecord>(
    "FinancialAssessment",
    financialAssessmentSchema,
  );
