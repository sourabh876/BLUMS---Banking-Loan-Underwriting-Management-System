import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

import { env } from "../../config/env.js";
import type { UserRole } from "@blums/shared";

interface AccessTokenPayload {
  userId: string;
  role: UserRole;
}

interface RefreshTokenPayload {
  userId: string;
  sessionId: string;
  tokenType: "refresh";
}

export const generateAccessToken = (
  payload: AccessTokenPayload
): string => {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: "15m",
    issuer: "blums-api",
    audience: "blums-client",
  });
};

export const generateRefreshToken = (
  userId: string,
  sessionId: string
): string => {
  const payload: RefreshTokenPayload = {
    userId,
    sessionId,
    tokenType: "refresh",
  };

  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: "7d",
    issuer: "blums-api",
    audience: "blums-client",
  });
};

export const createSessionId = (): string => {
  return randomUUID();
};

export const verifyAccessToken = (
  token: string
): AccessTokenPayload => {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: "blums-api",
    audience: "blums-client",
  });

  if (
    typeof payload === "string" ||
    typeof payload.userId !== "string" ||
    typeof payload.role !== "string"
  ) {
    throw new Error("Invalid access token payload");
  }

  return payload as unknown as AccessTokenPayload;
};

export const verifyRefreshToken = (
  token: string
): RefreshTokenPayload => {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: "blums-api",
    audience: "blums-client",
  });

  if (
    typeof payload === "string" ||
    typeof payload.userId !== "string" ||
    typeof payload.sessionId !== "string" ||
    payload.tokenType !== "refresh"
  ) {
    throw new Error("Invalid refresh token payload");
  }

  return payload as unknown as RefreshTokenPayload;
};