import { Router } from "express";

import { register, verifyEmail, login, refresh, logout, getCurrentUser, resetPassword, forgotPassword, resendVerificationOtp, changePassword } from "./auth.controller.js";

import { updateProfile, requestEmailChange , verifyEmailChange } from "../users/user.controller.js";

import { authenticate } from "./auth.middleware.js";
import { authorizeRoles } from "./role.middleware.js";

const router = Router();

//athentication routes
router.post("/register", register);
router.post("/verify-email", verifyEmail);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/me",authenticate,getCurrentUser);
router.post("/resend-verification", resendVerificationOtp);
router.patch("/change-password",authenticate,changePassword);


//user routes
router.patch("/profile",authenticate,updateProfile);
router.post( "/profile/change-email/request", authenticate, requestEmailChange );
router.post( "/profile/change-email/verify", authenticate, verifyEmailChange );

router.get(
  "/admin-test",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  (req, res) => {
    return res.status(200).json({
      success: true,
      message: "Admin access granted.",
      user: req.authUser,
    });
  }
);

export default router;