import { createHash, randomInt } from "node:crypto";
import { env } from "../../config/env.js";

export const generateOtp = (): string => {
  return randomInt(100000, 1000000).toString();
};

export const hashOtp = (otp: string): string => {
  return createHash("sha256")
    .update(`${otp}:${env.OTP_SECRET}`)
    .digest("hex");
};

export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;