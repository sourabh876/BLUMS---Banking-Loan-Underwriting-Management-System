import mongoose, { Schema, type InferSchemaType } from "mongoose";
import {
    USER_ROLES,
    USER_STATUSES,
} from "@blums/shared";

const userSchema = new Schema(
    {
        firstName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 50,
        },

        lastName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 50,
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true,
        },

        passwordHash: {
            type: String,
            required: true,
            select: false,
        },

        role: {
            type: String,
            enum: USER_ROLES,
            default: "CUSTOMER",
            required: true,
        },

        status: {
            type: String,
            enum: USER_STATUSES,
            default: "ACTIVE",
            required: true,
        },

        isEmailVerified: {
            type: Boolean,
            default: false,
        },
        emailVerificationOtpHash: {
            type: String,
            select: false,
        },

        emailVerificationOtpExpiresAt: {
            type: Date,
            select: false,
        },

        emailVerificationAttempts: {
            type: Number,
            default: 0,
            select: false,
        },
        emailVerificationLastSentAt: {
            type: Date,
            default: null,
            select: false,
        },

        passwordResetOtpHash: {
            type: String,
            select: false,
        },

        passwordResetOtpExpiresAt: {
            type: Date,
            select: false,
        },

        passwordResetAttempts: {
            type: Number,
            default: 0,
            select: false,
        },
        pendingEmail: {
            type: String,
            lowercase: true,
            trim: true,
            select: false,
        },

        emailChangeOtpHash: {
            type: String,
            select: false,
        },

        emailChangeOtpExpiresAt: {
            type: Date,
            select: false,
        },

        emailChangeAttempts: {
            type: Number,
            default: 0,
            select: false,
        },

        emailChangeLastSentAt: {
            type: Date,
            default: null,
            select: false,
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
        restoredAt: {
            type: Date,
            default: null,
        },
        restoredBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        restorationReason: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null,
        },

        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

export type UserDocument = InferSchemaType<typeof userSchema>;

export const User = mongoose.model("User", userSchema);