import type { RequestHandler } from "express";
import { User } from "../users/user.model.js";
import { verifyAccessToken } from "./token.utils.js";
import { clearAuthCookies } from "./auth.cookies.js";

export const authenticate: RequestHandler = async (req, res, next) => {
  const accessToken = req.cookies?.blums_access;

  if (!accessToken || typeof accessToken !== "string") {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }

  let payload;

  try {
    payload = verifyAccessToken(accessToken);
  } catch {
    clearAuthCookies(res);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired access token. Please log in again.",
    });
  }

  const user = await User.findById(payload.userId);

  if (!user || user.status !== "ACTIVE" || !user.isEmailVerified) {
    clearAuthCookies(res);

    return res.status(401).json({
      success: false,
      message: "Your account is unavailable. Please log in again.",
    });
  }

  req.authUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
  };

  return next();
};