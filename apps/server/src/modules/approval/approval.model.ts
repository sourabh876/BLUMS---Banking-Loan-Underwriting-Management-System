import mongoose, { Schema } from "mongoose";
import { ApprovalStatus } from "@blums/shared";

const approvalHistorySchema = new Schema(
  {
    previousStatus: {
      type: String,
      enum: Object.values(ApprovalStatus),
      required: true,
    },

    newStatus: {
      type: String,
      enum: Object.values(ApprovalStatus),
      required: true,
    },

    performedBy: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    performedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false },
);

const approvalSchema = new Schema(
  {
    applicationId: {
      type: Schema.Types.ObjectId,
      required: true,
      unique: true,
      immutable: true,
    },

    assessmentId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    eligibilityId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    riskId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    status: {
      type: String,
      enum: Object.values(ApprovalStatus),
      default: ApprovalStatus.PENDING,
      required: true,
    },

    initiatedBy: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },

    assignedTo: {
      type: Schema.Types.ObjectId,
    },

    decidedBy: {
      type: Schema.Types.ObjectId,
    },

    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    decidedAt: {
      type: Date,
    },

    history: {
      type: [approvalHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  },
);

approvalSchema.index({
  status: 1,
  createdAt: -1,
});

approvalSchema.index({
  assignedTo: 1,
  status: 1,
});

export const ApprovalModel = mongoose.model(
  "Approval",
  approvalSchema,
);