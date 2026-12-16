import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import { authorizeApplicationAccess } from "../../middlewares/application-access.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";
import { EligibilityModel } from "./eligibility.model.js";
import {
  calculateEligibility,
  getAllEligibilities,
  getLatestEligibility,
  getEligibilityHistory,
  getEligibilityById,
} from "./eligibility.controller.js";

const router = Router();

const canManageEligibility = authorizeRoles("ADMIN", "SUPER_ADMIN");

const authorizeEligibilityAccess: RequestHandler = async (req, res, next) => {
  try {
    const { eligibilityId } = req.params;

    if (
      typeof eligibilityId !== "string" ||
      !mongoose.isObjectIdOrHexString(eligibilityId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid eligibility ID.",
      });
      return;
    }

    const eligibility = await EligibilityModel.findById(eligibilityId)
      .select("applicationId")
      .lean();

    if (!eligibility) {
      res.status(404).json({
        success: false,
        message: "Eligibility record not found.",
      });
      return;
    }

    const application = await LoanApplication.findById(
      eligibility.applicationId
    )
      .select("status")
      .lean();

    if (!application || application.status === "DRAFT") {
      res.status(403).json({
        success: false,
        message: "Application access denied.",
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
};

// All eligibility routes require authentication.
router.use(authenticate);

// Calculate and save loan eligibility.
router.post(
  "/calculate",
  canManageEligibility,
  authorizeApplicationAccess,
  calculateEligibility
);

// Retrieve all eligibility records.
router.get("/", canManageEligibility, getAllEligibilities);

// Retrieve latest eligibility calculation for an application.
router.get(
  "/application/:applicationId/latest",
  canManageEligibility,
  authorizeApplicationAccess,
  getLatestEligibility
);

// Retrieve eligibility calculation history for an application.
router.get(
  "/application/:applicationId/history",
  canManageEligibility,
  authorizeApplicationAccess,
  getEligibilityHistory
);

// Retrieve eligibility record by ID.
router.get(
  "/:eligibilityId",
  canManageEligibility,
  authorizeEligibilityAccess,
  getEligibilityById
);

export default router;
