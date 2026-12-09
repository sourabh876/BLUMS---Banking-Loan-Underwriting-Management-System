
import mongoose, { Schema } from "mongoose";

import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
} from "@blums/shared";

const auditLogSchema = new Schema(
  {
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
    },

    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    targetType: {
      type: String,
      enum: AUDIT_TARGET_TYPES,
      required: true,
    },

    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    previousValue: {
      type: Schema.Types.Mixed,
      default: null,
    },

    newValue: {
      type: Schema.Types.Mixed,
      default: null,
    },

    ipAddress: {
      type: String,
      default: null,
    },

    userAgent: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Retrieve the audit history of a particular entity.
auditLogSchema.index({
  targetType: 1,
  targetId: 1,
  createdAt: -1,
});

// Retrieve actions performed by a particular user.
auditLogSchema.index({
  performedBy: 1,
  createdAt: -1,
});

// Filter audit events by action and date.
auditLogSchema.index({
  action: 1,
  createdAt: -1,
});

export const AuditLog = mongoose.model(
  "AuditLog",
  auditLogSchema
);
