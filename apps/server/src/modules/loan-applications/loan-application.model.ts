
import mongoose, { Schema } from "mongoose";

import {
  LOAN_APPLICATION_STATUSES,
} from "@blums/shared";

const loanApplicationSchema = new Schema(
  {
    applicationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    applicantId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedAt: {
      type: Date,
      default: null,
    },


    loanProductId: {
      type: Schema.Types.ObjectId,
      ref: "LoanProduct",
      required: true,
      index: true,
    },

    requestedAmount: {
      type: Number,
      required: true,
      min: 1,
    },

    loanTenureMonths: {
      type: Number,
      required: true,
      min: 1,
    },

    purpose: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    status: {
      type: String,
      enum: LOAN_APPLICATION_STATUSES,
      default: "DRAFT",
      required: true,
      index: true,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    reviewRemarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },

    productSnapshot: {
      name: { type: String, required: true },
      code: { type: String, required: true },
      category: { type: String, required: true },
      minAmount: { type: Number, required: true },
      maxAmount: { type: Number, required: true },
      minTenureMonths: { type: Number, required: true },
      maxTenureMonths: { type: Number, required: true },
      interestType: { type: String, required: true },
      minInterestRate: { type: Number, required: true },
      maxInterestRate: { type: Number, required: true },
      processingFeeType: { type: String, required: true },
      processingFeeValue: { type: Number, required: true },
    },

  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Useful indexes for customer and staff application listings.
loanApplicationSchema.index({
  applicantId: 1,
  createdAt: -1,
});

loanApplicationSchema.index({
  status: 1,
  createdAt: -1,
});

loanApplicationSchema.index({
  assignedTo: 1,
  status: 1,
  createdAt: -1,
});

export const LoanApplication = mongoose.model(
  "LoanApplication",
  loanApplicationSchema
);
