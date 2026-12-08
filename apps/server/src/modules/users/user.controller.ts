import mongoose from "mongoose";
import { timingSafeEqual, createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { User } from "./user.model.js";
import { updateProfileSchema, verifyEmailChangeSchema, requestEmailChangeSchema } from "./user.validation.js";
import { sendEmailChangeOtp, sendVerificationEmail } from "../notifications/email.service.js";
import { generateOtp, hashOtp, MAX_OTP_ATTEMPTS, OTP_EXPIRY_MS } from "../auth/otp.utils.js";
import { RefreshSession } from "../auth/refresh-session.model.js";
import { clearAuthCookies } from "../auth/auth.cookies.js";
import { createStaffUserSchema } from "./admin.validation.js";
import { hashPassword } from "../auth/auth.utils.js";
import { createAuditLog } from "../audit/audit-log.service.js";

export const updateProfile: RequestHandler = async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const validation = updateProfileSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid profile details.",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const user = await User.findById(req.authUser.id);

  if (!user || user.status !== "ACTIVE") {
    return res.status(404).json({
      success: false,
      message: "User account not found or unavailable.",
    });
  }

  if (validation.data.firstName !== undefined) {
    user.firstName = validation.data.firstName;
  }

  if (validation.data.lastName !== undefined) {
    user.lastName = validation.data.lastName;
  }

  await user.save();

  return res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    data: {
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
      },
    },
  });
};

export const requestEmailChange: RequestHandler = async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const validation = requestEmailChangeSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid new email address.",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const { newEmail } = validation.data;

  const user = await User.findById(req.authUser.id).select(
    "+pendingEmail +emailChangeOtpHash +emailChangeOtpExpiresAt " +
    "+emailChangeAttempts +emailChangeLastSentAt"
  );

  if (!user || user.status !== "ACTIVE") {
    return res.status(401).json({
      success: false,
      message: "User account is unavailable.",
    });
  }

  if (newEmail === user.email) {
    return res.status(400).json({
      success: false,
      message: "The new email must be different from your current email.",
    });
  }

  const existingUser = await User.findOne({ email: newEmail });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: "This email address is already registered.",
    });
  }

  const cooldownMs = 60 * 1000;
  const lastSentAt = user.emailChangeLastSentAt?.getTime() ?? 0;

  if (Date.now() - lastSentAt < cooldownMs) {
    return res.status(429).json({
      success: false,
      message: "Please wait before requesting another verification code.",
    });
  }

  const otp = generateOtp();

  user.pendingEmail = newEmail;
  user.emailChangeOtpHash = hashOtp(otp);
  user.emailChangeOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  user.emailChangeAttempts = 0;
  user.emailChangeLastSentAt = new Date();

  await user.save();

  await sendEmailChangeOtp(newEmail, otp);

  return res.status(200).json({
    success: true,
    message: "Verification code sent to your new email address.",
  });
};

export const verifyEmailChange: RequestHandler = async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const validation = verifyEmailChangeSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid six-digit OTP.",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const user = await User.findById(req.authUser.id).select(
    "+pendingEmail +emailChangeOtpHash +emailChangeOtpExpiresAt " +
    "+emailChangeAttempts"
  );

  if (
    !user ||
    !user.pendingEmail ||
    !user.emailChangeOtpHash ||
    !user.emailChangeOtpExpiresAt
  ) {
    return res.status(400).json({
      success: false,
      message: "No pending email verification request was found.",
    });
  }

  if (user.emailChangeOtpExpiresAt <= new Date()) {
    user.pendingEmail = undefined;
    user.emailChangeOtpHash = undefined;
    user.emailChangeOtpExpiresAt = undefined;
    user.emailChangeAttempts = 0;
    await user.save();

    return res.status(400).json({
      success: false,
      message: "Verification code expired. Please request a new one.",
    });
  }

  if (user.emailChangeAttempts >= MAX_OTP_ATTEMPTS) {
    return res.status(429).json({
      success: false,
      message: "Too many incorrect attempts. Request a new verification code.",
    });
  }

  const incomingHash = Buffer.from(hashOtp(validation.data.otp), "hex");
  const storedHash = Buffer.from(user.emailChangeOtpHash, "hex");

  const isOtpValid =
    incomingHash.length === storedHash.length &&
    timingSafeEqual(incomingHash, storedHash);

  if (!isOtpValid) {
    user.emailChangeAttempts += 1;
    await user.save();

    return res.status(400).json({
      success: false,
      message: "Invalid verification code.",
      remainingAttempts: Math.max(
        0,
        MAX_OTP_ATTEMPTS - user.emailChangeAttempts
      ),
    });
  }

  // Check again because another user may have registered this email
  // after the original request was made.
  const existingUser = await User.findOne({
    email: user.pendingEmail,
    _id: { $ne: user._id },
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: "This email address is already registered.",
    });
  }

  user.email = user.pendingEmail;
  user.isEmailVerified = true;

  user.pendingEmail = undefined;
  user.emailChangeOtpHash = undefined;
  user.emailChangeOtpExpiresAt = undefined;
  user.emailChangeAttempts = 0;
  user.emailChangeLastSentAt = undefined;

  try {
    await user.save();
  } catch (error) {
    // Protect against a duplicate email being registered concurrently.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    throw error;
  }

  // Require a fresh login after changing the account email.
  await RefreshSession.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  clearAuthCookies(res);

  return res.status(200).json({
    success: true,
    message: "Email address updated successfully. Please log in again.",
    data: {
      email: user.email,
      isEmailVerified: user.isEmailVerified,
    },
  });
};


export const createStaffUser: RequestHandler = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const validation = createStaffUserSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee details.",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { firstName, lastName, email, password, role } = validation.data;

    // ADMIN cannot create another ADMIN.
    if (
      req.authUser.role === "ADMIN" &&
      role === "ADMIN"
    ) {
      return res.status(403).json({
        success: false,
        message: "Only a SUPER_ADMIN can create an ADMIN account.",
      });
    }

    // Only SUPER_ADMIN and ADMIN may create staff accounts.
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.authUser.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to create staff accounts.",
      });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await hashPassword(password);
    const otp = generateOtp();

    // Create user and audit record atomically.
    const user = await session.withTransaction(async () => {
      const [createdUser] = await User.create(
        [
          {
            firstName,
            lastName,
            email,
            passwordHash,
            role,
            status: "ACTIVE",
            isEmailVerified: false,
            emailVerificationOtpHash: hashOtp(otp),
            emailVerificationOtpExpiresAt: new Date(
              Date.now() + OTP_EXPIRY_MS
            ),
            emailVerificationAttempts: 0,
          },
        ],
        { session }
      );

      await createAuditLog({
        action: "STAFF_USER_CREATED",
        performedBy: req.authUser!.id, 
        targetType: "USER",
        targetId: createdUser.id,
        newValue: {
          role: createdUser.role,
          status: createdUser.status,
        },
        request: req,
        session,
      });

      return createdUser;
    });

    // Send email only after the transaction commits.
    await sendVerificationEmail(email, otp);

    return res.status(201).json({
      success: true,
      message: "Staff account created. Verification email sent.",
      data: {
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
          status: user.status,
          isEmailVerified: user.isEmailVerified,
        },
      },
    });
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
};
