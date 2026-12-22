import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import { authorizeApplicationAccess } from "../../middlewares/application-access.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";
import {
  createApproval,
  getAllApprovals,
  getApprovalByApplicationId,
  getApprovalById,
  startReview,
  updateDecision,
} from "./approval.controller.js";
import { approvalService, ApprovalServiceError } from "./approval.service.js";

const router = Router();

const canManageApprovals = authorizeRoles("ADMIN", "SUPER_ADMIN");

const authorizeApprovalAccess: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (typeof id !== "string" || !mongoose.isObjectIdOrHexString(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid approval ID.",
      });
      return;
    }

    const approval = await approvalService.getApprovalById(id);

    const application = await LoanApplication.findById(approval.applicationId)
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
    if (error instanceof ApprovalServiceError) {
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

// All approval workflow routes require authentication.
router.use(authenticate);

// Initiate loan approval.
router.post("/", canManageApprovals, authorizeApplicationAccess, createApproval);

// Retrieve all approval records.
router.get("/", canManageApprovals, getAllApprovals);

// Retrieve approval by application ID.
router.get(
  "/application/:applicationId",
  canManageApprovals,
  authorizeApplicationAccess,
  getApprovalByApplicationId
);

// Retrieve individual approval record.
router.get("/:id", canManageApprovals, authorizeApprovalAccess, getApprovalById);

// Start or resume approval review.
router.patch(
  "/:id/review",
  canManageApprovals,
  authorizeApprovalAccess,
  startReview
);

// Approve, reject, or hold loan application.
router.patch(
  "/:id/decision",
  canManageApprovals,
  authorizeApprovalAccess,
  updateDecision
);

export default router;
