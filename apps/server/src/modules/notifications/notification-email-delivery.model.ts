
import mongoose, { Schema } from "mongoose";

const notificationEmailDeliverySchema = new Schema(
    {
        jobId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        outboxEventId: {
            type: Schema.Types.ObjectId,
            ref: "OutboxEvent",
            required: true,
            index: true,
        },

        recipientEmail: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },

        status: {
            type: String,
            enum: ["PENDING", "PROCESSING", "SENT", "FAILED","REJECTED", "RECOVERING","EXHAUSTED","NEEDS_REVIEW"],
            default: "PENDING",
            required: true,
            index: true,
        },

        attempts: {
            type: Number,
            default: 0,
            min: 0,
        },
        recoveryAttempts: {
            type: Number,
            default: 0,
            min: 0,
        },

        nextRecoveryAt: {
            type: Date,
            default: null,
        },

        lastRecoveryAt: {
            type: Date,
            default: null,
        },

        lockedAt: {
            type: Date,
            default: null,
        },

        lockToken: {
            type: String,
            default: null,
        },

        sentAt: {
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

notificationEmailDeliverySchema.index({
    status: 1,
    lockedAt: 1,
});

notificationEmailDeliverySchema.index({
  status: 1,
  nextRecoveryAt: 1,
  createdAt: 1,
});

export const NotificationEmailDelivery = mongoose.model(
    "NotificationEmailDelivery",
    notificationEmailDeliverySchema
);
