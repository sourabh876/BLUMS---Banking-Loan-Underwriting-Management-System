import type { RequestHandler } from "express";
import { createHash, timingSafeEqual } from "node:crypto";

import { RefreshSession } from "./refresh-session.model.js";
import { User } from "../users/user.model.js";
import { hashPassword, comparePassword } from "./auth.utils.js";
import { registerSchema, verifyEmailSchema, loginSchema, resetPasswordSchema, forgotPasswordSchema, resendVerificationSchema, changePasswordSchema } from "./auth.validation.js";
import { sendVerificationEmail, sendPasswordResetEmail } from "../notifications/email.service.js";
import {
  createSessionId,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  verifyAccessToken
} from "./token.utils.js";

import { setAuthCookies, clearAuthCookies } from "./auth.cookies.js";
 
import {
    generateOtp,
    hashOtp,
    OTP_EXPIRY_MS,
    MAX_OTP_ATTEMPTS
} from "./otp.utils.js";


export const verifyEmail: RequestHandler = async (req, res) => {
  const validation = verifyEmailSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid verification details",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const { email, otp } = validation.data;

  const user = await User.findOne({ email }).select(
    "+emailVerificationOtpHash +emailVerificationOtpExpiresAt +emailVerificationAttempts"
  );

  if (!user) {
    return res.status(404).json({
      success: false,
      message: "Account not found",
    });
  }

  if (user.isEmailVerified) {
    return res.status(200).json({
      success: true,
      message: "Email is already verified",
    });
  }

  if (
    !user.emailVerificationOtpHash ||
    !user.emailVerificationOtpExpiresAt
  ) {
    return res.status(400).json({
      success: false,
      message: "No active verification code. Request a new one.",
    });
  }

  if (
    user.emailVerificationAttempts >= MAX_OTP_ATTEMPTS
  ) {
    return res.status(429).json({
      success: false,
      message: "Too many incorrect attempts. Request a new OTP.",
    });
  }

  if (user.emailVerificationOtpExpiresAt.getTime() < Date.now()) {
    return res.status(400).json({
      success: false,
      message: "OTP has expired. Request a new one.",
    });
  }

  if (hashOtp(otp) !== user.emailVerificationOtpHash) {
    user.emailVerificationAttempts += 1;
    await user.save();

    return res.status(400).json({
      success: false,
      message: "Incorrect verification code",
    });
  }

  user.isEmailVerified = true;
  user.emailVerificationOtpHash = undefined;
  user.emailVerificationOtpExpiresAt = undefined;
  user.emailVerificationAttempts = 0;

  await user.save();

  return res.status(200).json({
    success: true,
    message: "Email verified successfully. You can now log in.",
  });
};



export const register: RequestHandler = async (req, res) => {
    // 1. Validate incoming request
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    const { firstName, lastName, email, password } = validation.data;

    // 2. Check whether the email already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
        return res.status(409).json({
            success: false,
            message: "An account with this email already exists",
        });
    }

    // 3. Hash the password
    const passwordHash = await hashPassword(password);

    // 4. Create customer account
    try {
        // Generate verification OTP
        const otp = generateOtp();
        const otpHash = hashOtp(otp);

        // Create customer account
        const user = await User.create({
            firstName,
            lastName,
            email,
            passwordHash,
            role: "CUSTOMER",
            status: "ACTIVE",
            isEmailVerified: false,
            emailVerificationOtpHash: otpHash,
            emailVerificationOtpExpiresAt: new Date(
                Date.now() + OTP_EXPIRY_MS
            ),
            emailVerificationAttempts: 0,
        });

        // Send verification email
        await sendVerificationEmail(user.email, otp);

        return res.status(201).json({
            success: true,
            message: "Account created. Please verify your email.",
            data: {
                email: user.email,
                requiresEmailVerification: true,
            },
        });
    } catch (error: unknown) {
        // Handle duplicate email caused by concurrent requests
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 11000
        ) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists",
            });
        }

        throw error;
    }
};


export const login: RequestHandler = async (req, res) => {
  // 1. Validate request
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid login details",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const { email, password } = validation.data;

  // 2. Find user and explicitly include passwordHash
  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  // 3. Verify account status
  if (user.status !== "ACTIVE") {
    return res.status(403).json({
      success: false,
      message: "Your account is not active",
    });
  }

  // 4. Verify email
  if (!user.isEmailVerified) {
    return res.status(403).json({
      success: false,
      message: "Please verify your email before logging in",
      requiresEmailVerification: true,
    });
  }

  // 5. Compare password
  const isPasswordValid = await comparePassword(
    password,
    user.passwordHash
  );

  if (!isPasswordValid) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  // 6. Generate tokens
  const userId = user.id;
  const sessionId = createSessionId();

  const accessToken = generateAccessToken({
    userId,
    role: user.role,
  });

  const refreshToken = generateRefreshToken(
    userId,
    sessionId
  );

  // 7. Hash refresh token before storing it
  const tokenHash = createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  // 8. Create database session
  await RefreshSession.create({
    _id: sessionId,
    userId: user._id,
    tokenHash,
    expiresAt: new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    ),
  });

  // 9. Update last login
  user.lastLoginAt = new Date();
  await user.save();

  // 10. Set secure cookies
  setAuthCookies(res, accessToken, refreshToken);

  return res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    },
  });
};


export const refresh: RequestHandler = async (req, res) => {
  const refreshToken = req.cookies?.blums_refresh;

  if (!refreshToken) {
    clearAuthCookies(res);

    return res.status(401).json({
      success: false,
      message: "Refresh token is missing. Please log in again.",
    });
  }

  try {
    // 1. Verify the refresh token's signature and expiry.
    const payload = verifyRefreshToken(refreshToken);

    // 2. Check that the user still exists and is active.
    const user = await User.findById(payload.userId);

    if (!user || user.status !== "ACTIVE") {
      clearAuthCookies(res);

      return res.status(401).json({
        success: false,
        message: "Your session is no longer valid. Please log in again.",
      });
    }

    // 3. Hash the incoming refresh token.
    const currentTokenHash = createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // 4. Generate replacement tokens.
    const newAccessToken = generateAccessToken({
      userId: user.id,
      role: user.role,
    });

    const newRefreshToken = generateRefreshToken(
      user.id,
      payload.sessionId
    );

    const newTokenHash = createHash("sha256")
      .update(newRefreshToken)
      .digest("hex");

    // 5. Atomically replace the old token hash.
    // The old refresh token cannot be reused after this update.
    const updatedSession = await RefreshSession.findOneAndUpdate(
      {
        _id: payload.sessionId,
        userId: user._id,
        tokenHash: currentTokenHash,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          tokenHash: newTokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedSession) {
      clearAuthCookies(res);

      return res.status(401).json({
        success: false,
        message: "Session expired or invalid. Please log in again.",
      });
    }

    // 6. Send the new tokens as HttpOnly cookies.
    setAuthCookies(res, newAccessToken, newRefreshToken);

    return res.status(200).json({
      success: true,
      message: "Session refreshed successfully",
      data: {
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
          status: user.status,
        },
      },
    });
  } catch {
    clearAuthCookies(res);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired refresh token. Please log in again.",
    });
  }
};


export const logout: RequestHandler = async (req, res) => {
  const refreshToken = req.cookies?.blums_refresh;

  if (refreshToken && typeof refreshToken === "string") {
    try {
      const payload = verifyRefreshToken(refreshToken);

      // Revoke this device's session in MongoDB.
      await RefreshSession.findOneAndUpdate(
        {
          _id: payload.sessionId,
          userId: payload.userId,
          revokedAt: null,
        },
        {
          $set: { revokedAt: new Date() },
        }
      );
    } catch {
      // Even if the token is invalid or expired, clear browser cookies.
    }
  }

  clearAuthCookies(res);

  return res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
};


export const getCurrentUser: RequestHandler = async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      user: req.authUser,
    },
  });
};


export const forgotPassword: RequestHandler = async (req, res) => {
  const validation = forgotPasswordSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid email address.",
    });
  }

  const { email } = validation.data;
  const user = await User.findOne({ email });

  // Do not reveal whether an account exists.
  if (!user) {
    return res.status(200).json({
      success: true,
      message: "If an account exists, a password reset code has been sent.",
    });
  }

  const otp = generateOtp();

  user.passwordResetOtpHash = hashOtp(otp);
  user.passwordResetOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  user.passwordResetAttempts = 0;

  await user.save();

  await sendPasswordResetEmail(email, otp);

  return res.status(200).json({
    success: true,
    message: "If an account exists, a password reset code has been sent.",
  });
};

export const resetPassword: RequestHandler = async (req, res) => {
  const validation = resetPasswordSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid password reset details.",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const { email, otp, newPassword } = validation.data;

  const user = await User.findOne({ email }).select(
    "+passwordResetOtpHash " +
    "+passwordResetOtpExpiresAt " +
    "+passwordResetAttempts"
  );

  if (!user || !user.passwordResetOtpHash) {
    return res.status(400).json({
      success: false,
      message: "Invalid or expired reset code.",
    });
  }

  if (
    !user.passwordResetOtpExpiresAt ||
    user.passwordResetOtpExpiresAt <= new Date()
  ) {
    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpiresAt = undefined;
    user.passwordResetAttempts = 0;
    await user.save();

    return res.status(400).json({
      success: false,
      message: "Reset code has expired. Please request a new one.",
    });
  }

  if (user.passwordResetAttempts >= MAX_OTP_ATTEMPTS) {
    return res.status(429).json({
      success: false,
      message: "Too many incorrect attempts. Request a new reset code.",
    });
  }

  const incomingHash = Buffer.from(hashOtp(otp), "hex");
  const storedHash = Buffer.from(user.passwordResetOtpHash, "hex");

  const isOtpValid =
    incomingHash.length === storedHash.length &&
    timingSafeEqual(incomingHash, storedHash);

  if (!isOtpValid) {
    user.passwordResetAttempts += 1;
    await user.save();

    return res.status(400).json({
      success: false,
      message: "Invalid or expired reset code.",
      remainingAttempts: Math.max(
        0,
        MAX_OTP_ATTEMPTS - user.passwordResetAttempts
      ),
    });
  }

  // Hash and update the new password.
  user.passwordHash = await hashPassword(newPassword);

  // Clear the OTP after successful password reset.
  user.passwordResetOtpHash = undefined;
  user.passwordResetOtpExpiresAt = undefined;
  user.passwordResetAttempts = 0;

  await user.save();

  // Revoke all refresh sessions belonging to this user.
  await RefreshSession.updateMany(
    {
      userId: user._id,
      revokedAt: null,
    },
    {
      $set: { revokedAt: new Date() },
    }
  );

  clearAuthCookies(res);

  return res.status(200).json({
    success: true,
    message: "Password reset successfully. Please log in again.",
  });
};


export const resendVerificationOtp: RequestHandler = async (req, res) => {
  const validation = resendVerificationSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid email address.",
    });
  }

  const { email } = validation.data;

  const genericResponse = {
    success: true,
    message: "If the account exists and requires verification, a new OTP will be sent.",
  };

  const user = await User.findOne({ email }).select(
    "+emailVerificationOtpHash " +
    "+emailVerificationOtpExpiresAt " +
    "+emailVerificationAttempts " +
    "+emailVerificationLastSentAt"
  );

  // Avoid revealing whether an account exists or is verified.
  if (!user || user.isEmailVerified || user.status !== "ACTIVE") {
    return res.status(200).json(genericResponse);
  }

  const cooldownMs = 60 * 1000;
  const lastSentAt = user.emailVerificationLastSentAt?.getTime() ?? 0;

  if (Date.now() - lastSentAt < cooldownMs) {
    return res.status(200).json(genericResponse);
  }

  const otp = generateOtp();

  user.emailVerificationOtpHash = hashOtp(otp);
  user.emailVerificationOtpExpiresAt = new Date(
    Date.now() + OTP_EXPIRY_MS
  );
  user.emailVerificationAttempts = 0;
  user.emailVerificationLastSentAt = new Date();

  await user.save();

  await sendVerificationEmail(email, otp);

  return res.status(200).json(genericResponse);
};

export const changePassword: RequestHandler = async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const validation = changePasswordSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid password details.",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const { currentPassword, newPassword } = validation.data;

  const user = await User.findById(req.authUser.id).select("+passwordHash");

  if (!user || user.status !== "ACTIVE") {
    return res.status(401).json({
      success: false,
      message: "User account is unavailable.",
    });
  }

  const isCurrentPasswordValid = await comparePassword(
    currentPassword,
    user.passwordHash
  );

  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      message: "Current password is incorrect.",
    });
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();

  // Revoke every active refresh session for this user.
  await RefreshSession.updateMany(
    {
      userId: user._id,
      revokedAt: null,
    },
    {
      $set: { revokedAt: new Date() },
    }
  );

  clearAuthCookies(res);

  return res.status(200).json({
    success: true,
    message: "Password changed successfully. Please log in again.",
  });
};