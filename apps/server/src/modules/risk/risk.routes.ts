import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import { authorizeApplicationAccess } from "../../middlewares/application-access.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";
import {
  calculateRisk,
  getAllRiskEvaluations,
  getRiskByApplicationId,
  getRiskById,
} from "./risk.controller.js";
import { riskService, RiskServiceError } from "./risk.service.js";

const router = Router();

const canManageRisk = authorizeRoles("ADMIN", "SUPER_ADMIN");

const authorizeRiskAccess: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (typeof id !== "string" || !mongoose.isObjectIdOrHexString(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid risk evaluation ID.",
      });
      return;
    }

    const risk = await riskService.getRiskById(id);

    const application = await LoanApplication.findById(risk.applicationId)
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
    if (error instanceof RiskServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
        code: error.code,
      });
      return;
    }

    next(error);
  }
};

// All risk evaluation routes require authentication.
router.use(authenticate);

// Calculate and save risk evaluation.
router.post(
  "/calculate",
  canManageRisk,
  authorizeApplicationAccess,
  calculateRisk
);

// Retrieve all risk evaluations.
router.get("/", canManageRisk, getAllRiskEvaluations);

// Retrieve risk evaluation by application ID.
router.get(
  "/application/:applicationId",
  canManageRisk,
  authorizeApplicationAccess,
  getRiskByApplicationId
);

// Retrieve individual risk evaluation.
router.get("/:id", canManageRisk, authorizeRiskAccess, getRiskById);

export default router;
