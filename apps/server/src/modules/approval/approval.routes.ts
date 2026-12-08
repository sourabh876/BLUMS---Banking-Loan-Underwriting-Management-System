/**
 * BLUMS - Approval Workflow Routes
 * Part B: Decision & Analytics
 */

import {
  Router,
  type RequestHandler,
} from "express";

import {
  createApprovalController,
  type ApprovalControllerDependencies,
} from "./approval.controller.js";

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

// 2. Create protected approval router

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

  // 3. Fail closed if security is unavailable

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

  // 4. Verify service dependencies

  if (
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getAuthenticatedUserId !== "function"
  ) {
    throw new Error(
      "Missing approval service dependencies",
    );
  }

  // 5. Initialize controller

  const controller =
    createApprovalController(dependencies);

  // 6. Require authentication for all routes

  router.use(authenticate);

  /**
   * POST /api/v1/approval
   * Initiate loan approval.
   */

  router.post(
    "/",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.createApproval,
  );

  /**
   * GET /api/v1/approval
   * Retrieve paginated approval records.
   */

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllApprovals,
  );

  /**
   * GET /api/v1/approval/application/:applicationId
   * Retrieve approval by application ID.
   */

  router.get(
    "/application/:applicationId",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getApprovalByApplicationId,
  );

  /**
   * GET /api/v1/approval/:id
   * Retrieve individual approval record.
   */

  router.get(
    "/:id",
    authorizeRead,
    authorizeApprovalAccess,
    controller.getApprovalById,
  );

  /**
   * PATCH /api/v1/approval/:id/review
   * Start or resume approval review.
   */

  router.patch(
    "/:id/review",
    authorizeReview,
    authorizeApprovalAccess,
    controller.startReview,
  );

  /**
   * PATCH /api/v1/approval/:id/decision
   * Approve, reject or hold a loan application.
   */

  router.patch(
    "/:id/decision",
    authorizeDecision,
    authorizeApprovalAccess,
    controller.updateDecision,
  );

  return router;
};

// 7. Default export

export default createApprovalRouter;