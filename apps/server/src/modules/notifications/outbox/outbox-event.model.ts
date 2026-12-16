
import mongoose, { Schema } from "mongoose";

export const OUTBOX_EVENT_TYPES = [
  "DOCUMENT_NOTIFICATION_EMAIL",
] as const;

export type OutboxEventType =
  (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_EVENT_STATUSES = [
  "PENDING",
  "PROCESSING",
  "PROCESSED",
] as const;

export type OutboxEventStatus =
  (typeof OUTBOX_EVENT_STATUSES)[number];

const outboxEventSchema = new Schema(
  {
    eventType: {
      type: String,
      enum: OUTBOX_EVENT_TYPES,
      required: true,
    },

    eventKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    aggregateType: {
      type: String,
      required: true,
      enum: ["DOCUMENT"],
    },

    aggregateId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    payload: {
      email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
      },

      title: {
        type: String,
        required: true,
        trim: true,
      },

      message: {
        type: String,
        required: true,
        trim: true,
      },
    },

    status: {
      type: String,
      enum: OUTBOX_EVENT_STATUSES,
      default: "PENDING",
      required: true,
      index: true,
    },

    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    availableAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    lockedAt: {
      type: Date,
      default: null,
    },

    lockToken: {
      type: String,
      default: null,
    },

    processedAt: {
      type: Date,
      default: null,
    },

    lastError: {
      type: String,
      default: null,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Find pending events efficiently.
outboxEventSchema.index({
  status: 1,
  availableAt: 1,
  createdAt: 1,
});

// Recover events that were left processing after a crash.
outboxEventSchema.index({
  status: 1,
  lockedAt: 1,
});

export const OutboxEvent = mongoose.model(
  "OutboxEvent",
  outboxEventSchema
);
