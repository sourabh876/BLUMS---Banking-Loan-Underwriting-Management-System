import { Schema, model } from "mongoose";

import {
  RiskGrade,
  type RiskEvaluation,
} from "@blums/shared";

type RiskDocument = Omit<
  RiskEvaluation,
  "id" | "evaluatedAt" | "createdAt" | "updatedAt"
> & {
  evaluatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

// 1. Reusable number validation

const requiredNumber = {
  type: Number,
  required: true,
  validate: {
    validator: (value: number) => Number.isFinite(value),
    message: "Value must be a finite number",
  },
};

const nonNegative = {
  ...requiredNumber,
  min: 0,
};

const nonNegativeInteger = {
  ...nonNegative,
  validate: {
    validator: (value: number) =>
      Number.isSafeInteger(value),
    message: "Value must be a valid integer",
  },
};

const nullableNumber = {
  type: Number,
  default: null,
  min: 0,
  validate: {
    validator: (value: number | null) =>
      value === null || Number.isFinite(value),
    message: "Value must be null or a finite number",
  },
};

// 2. Risk reason schema

const reasonSchema = new Schema(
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
  { _id: false }
);

// 3. Risk score breakdown

const scoreBreakdownSchema = new Schema(
  {
    creditScore: {
      ...nullableNumber,
      max: 35,
    },

    foirScore: {
      ...nullableNumber,
      max: 25,
    },

    employmentScore: {
      ...nullableNumber,
      max: 15,
    },

    repaymentCapacityScore: {
      ...nullableNumber,
      max: 15,
    },

    netWorthScore: {
      ...nullableNumber,
      max: 10,
    },

    totalScore: {
      ...nullableNumber,
      max: 100,
    },
  },
  { _id: false }
);

// 4. Main Risk Evaluation schema

const riskSchema = new Schema<RiskDocument>(
  {
    applicationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    financialAssessmentId: {
      type: String,
      required: true,
      trim: true,
    },

    eligibilityId: {
      type: String,
      required: true,
      trim: true,
    },

    applicant: {
      employmentDurationMonths: nonNegativeInteger,
    },

    financials: {
      totalMonthlyIncome: nonNegative,
      netWorth: requiredNumber,
    },

    financialAssessmentStatus: {
      type: String,
      enum: [
        "PENDING",
        "IN_PROGRESS",
        "COMPLETED",
        "REQUIRES_REVIEW",
      ],
      required: true,
    },

    financialAssessmentFlags: {
      type: [reasonSchema],
      default: [],
    },

    eligibility: {
      projectedFOIR: nullableNumber,

      requestedEMI: nonNegative,

      residualIncomeAfterEMI: requiredNumber,
    },

    eligibilityStatus: {
      type: String,
      enum: [
        "ELIGIBLE",
        "CONDITIONALLY_ELIGIBLE",
        "NOT_ELIGIBLE",
      ],
      required: true,
    },

    scoreBreakdown: {
      type: scoreBreakdownSchema,
      required: true,
    },

    riskGrade: {
      type: String,
      enum: Object.values(RiskGrade),
      required: true,
    },

    recommendation: {
      type: String,
      enum: [
        "RECOMMEND_APPROVAL",
        "MANUAL_REVIEW",
        "RECOMMEND_REJECTION",
      ],
      required: true,
    },

    reasons: {
      type: [reasonSchema],
      default: [],
    },

    remarks: {
      type: String,
      trim: true,
    },

    evaluatedBy: {
      type: String,
      required: true,
      trim: true,
    },

    evaluatedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// 5. Indexes for filtering and reporting

riskSchema.index({
  riskGrade: 1,
  evaluatedAt: -1,
});

riskSchema.index({
  recommendation: 1,
  evaluatedAt: -1,
});

riskSchema.index({
  evaluatedBy: 1,
  evaluatedAt: -1,
});

// 6. Export Risk Evaluation model

export const RiskModel = model<RiskDocument>(
  "RiskEvaluation",
  riskSchema
);