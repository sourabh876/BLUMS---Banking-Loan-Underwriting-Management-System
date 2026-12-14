/**
 * BLUMS - Approval Workflow Routes
 * Part B: Decision & Analytics
 */

import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authorizeRoles } from "../auth/role.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";

import {
  createApprovalController,
  type ApprovalControllerDependencies,
} from "./approval.controller.js";

import {
  approvalService,
  ApprovalServiceError,
} from "./approval.service.js";

// 1. Security and service dependencies

export interface ApprovalRouteDependencies
  extends ApprovalControllerDependencies {
  authenticate: RequestHandler;
  authorizeWrite: RequestHandler;
  authorizeRead: RequestHandler;
  authorizeReview: RequestHandler;
  authorizeDecision: RequestHandler;
  authorizeApplicationAccess: RequestHandler;
  authorizeApprovalAccess: RequestHandler;
  authorizeListAccess: RequestHandler;
}

// 2. Approval record access middleware

const authorizeApprovalRoles = authorizeRoles(
  "ADMIN",
  "SUPER_ADMIN",
);

export const authorizeApprovalAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  return authorizeApprovalRoles(
    req,
    res,
    async (error?: unknown) => {
      if (error) {
        next(error);
        return;
      }

      try {
        const { id } = req.params;

        // Validate approval record ID
        if (
          typeof id !== "string" ||
          !mongoose.isObjectIdOrHexString(id)
        ) {
          res.status(400).json({
            success: false,
            message: "Invalid approval ID.",
          });
          return;
        }

        // Retrieve approval record
        const approval =
          await approvalService.getApprovalById(id);

        // Verify associated loan application
        const application = await LoanApplication
          .findById(approval.applicationId)
          .select("status")
          .lean();

        if (
          !application ||
          application.status === "DRAFT"
        ) {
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
    },
  );
};

// 3. Create protected approval router

export const createApprovalRouter = (
  dependencies: ApprovalRouteDependencies,
): Router => {
  const router = Router();

  if (!dependencies) {
    throw new Error("Missing approval dependencies");
  }

  const {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeReview,
    authorizeDecision,
    authorizeApplicationAccess,
    authorizeApprovalAccess,
    authorizeListAccess,
  } = dependencies;

  // Verify required security middleware
  const requiredMiddleware = {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeReview,
    authorizeDecision,
    authorizeApplicationAccess,
    authorizeApprovalAccess,
    authorizeListAccess,
  };

  for (const [name, middleware] of Object.entries(
    requiredMiddleware,
  )) {
    if (typeof middleware !== "function") {
      throw new Error(
        `Missing approval middleware: ${name}`,
      );
    }
  }

  // Verify required service dependencies
  if (
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getAuthenticatedUserId !== "function"
  ) {
    throw new Error(
      "Missing approval service dependencies",
    );
  }

  // Initialize controller
  const controller = createApprovalController(dependencies);

  // 4. Require authentication for all approval routes

  router.use(authenticate);

  // 5. Initiate loan approval
  // POST /api/v1/approval

  router.post(
    "/",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.createApproval,
  );

  // 6. Retrieve all approval records
  // GET /api/v1/approval

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllApprovals,
  );

  // 7. Retrieve approval by application ID
  // GET /api/v1/approval/application/:applicationId

  router.get(
    "/application/:applicationId",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getApprovalByApplicationId,
  );

  // 8. Retrieve individual approval record
  // GET /api/v1/approval/:id

  router.get(
    "/:id",
    authorizeRead,
    authorizeApprovalAccess,
    controller.getApprovalById,
  );

  // 9. Start or resume approval review
  // PATCH /api/v1/approval/:id/review

  router.patch(
    "/:id/review",
    authorizeReview,
    authorizeApprovalAccess,
    controller.startReview,
  );

  // 10. Approve, reject or hold loan application
  // PATCH /api/v1/approval/:id/decision

  router.patch(
    "/:id/decision",
    authorizeDecision,
    authorizeApprovalAccess,
    controller.updateDecision,
  );

  return router;
};

// 11. Default export

export default createApprovalRouter;