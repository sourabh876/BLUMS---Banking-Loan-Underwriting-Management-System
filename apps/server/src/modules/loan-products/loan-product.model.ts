import mongoose, { Schema } from "mongoose";

import {
  LOAN_PRODUCT_STATUSES,
  LOAN_CATEGORIES,
  INTEREST_TYPES,
  PROCESSING_FEE_TYPES,
} from "@blums/shared";

const loanProductSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 30,
    },

    category: {
      type: String,
      enum: LOAN_CATEGORIES,
      required: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    minAmount: {
      type: Number,
      required: true,
      min: 1,
    },

    maxAmount: {
      type: Number,
      required: true,
      min: 1,
    },

    minTenureMonths: {
      type: Number,
      required: true,
      min: 1,
    },

    maxTenureMonths: {
      type: Number,
      required: true,
      min: 1,
    },

    interestType: {
      type: String,
      enum: INTEREST_TYPES,
      required: true,
    },

    minInterestRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    maxInterestRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    processingFeeType: {
      type: String,
      enum: PROCESSING_FEE_TYPES,
      required: true,
    },

    processingFeeValue: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: LOAN_PRODUCT_STATUSES,
      default: "DRAFT",
      required: true,
      index: true,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    archivedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Database-level indexes.
loanProductSchema.index({ name: 1 });
loanProductSchema.index({ category: 1, status: 1 });
loanProductSchema.index({ status: 1, createdAt: -1 });

export const LoanProduct = mongoose.model(
  "LoanProduct",
  loanProductSchema
);
