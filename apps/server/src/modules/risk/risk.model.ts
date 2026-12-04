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

const nonNegative = {
  type: Number,
  required: true,
  min: 0,
};

const requiredNumber = {
  type: Number,
  required: true,
};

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

const scoreBreakdownSchema = new Schema(
  {
    creditScore: {
      ...nonNegative,
      max: 35,
    },

    foirScore: {
      ...nonNegative,
      max: 25,
    },

    employmentScore: {
      ...nonNegative,
      max: 15,
    },

    repaymentCapacityScore: {
      ...nonNegative,
      max: 15,
    },

    netWorthScore: {
      ...nonNegative,
      max: 10,
    },

    totalScore: {
      ...nonNegative,
      max: 100,
    },
  },
  { _id: false }
);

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
      creditScore: {
        type: Number,
        min: 300,
        max: 900,
        default: null,
      },

      employmentDurationMonths: nonNegative,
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
      projectedFOIR: {
        type: Number,
        min: 0,
        default: null,
      },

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

    policy: {
      minCreditScore: {
        ...requiredNumber,
        min: 300,
        max: 900,
      },

      maxFOIR: {
        ...requiredNumber,
        min: Number.MIN_VALUE,
        max: 100,
      },

      minEmploymentDurationMonths: nonNegative,

      minResidualIncome: nonNegative,

      lowRiskMinScore: {
        ...nonNegative,
        max: 100,
      },

      mediumRiskMinScore: {
        ...nonNegative,
        max: 100,
      },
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

// Indexes for efficient filtering and reporting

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

export const RiskModel = model<RiskDocument>(
  "RiskEvaluation",
  riskSchema
);