
import mongoose, { Schema } from "mongoose";

import {
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
} from "@blums/shared";

const loanDocumentSchema = new Schema(
  {
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: "LoanApplication",
      required: true,
      index: true,
    },

    applicantId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
    },

    // Original filename provided by the user.
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    // Private storage identifier. Never expose this directly to customers.
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },

    mimeType: {
      type: String,
      required: true,
    },

    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },

    checksum: {
      type: String,
      required: true,
    },

    verificationStatus: {
      type: String,
      enum: DOCUMENT_VERIFICATION_STATUSES,
      default: "PENDING",
      required: true,
      index: true,
    },

    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },

    // Links a replacement upload to the previous document.
    replacesDocumentId: {
      type: Schema.Types.ObjectId,
      ref: "LoanDocument",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

loanDocumentSchema.index({
  applicationId: 1,
  documentType: 1,
  createdAt: -1,
});

loanDocumentSchema.index({
  applicantId: 1,
  createdAt: -1,
});

loanDocumentSchema.index({
  verificationStatus: 1,
  createdAt: -1,
});

loanDocumentSchema.index(
  { replacesDocumentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      replacesDocumentId: { $type: "objectId" },
    },
  }
);

export const LoanDocument = mongoose.model(
  "LoanDocument",
  loanDocumentSchema
);
