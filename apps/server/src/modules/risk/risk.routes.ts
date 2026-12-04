/**
 * BLUMS - Risk Evaluation Routes
 * Part B: Decision & Analytics
 */

import {
  Router,
  type RequestHandler,
} from "express";

import {
  createRiskController,
} from "./risk.controller.js";

import type {
  RiskDependencies,
} from "./risk.service.js";

// 1. Security and service dependencies

export interface RiskRouteDependencies
  extends RiskDependencies {
  authenticate: RequestHandler;

  authorizeWrite: RequestHandler;

  authorizeRead: RequestHandler;

  authorizeApplicationAccess: RequestHandler;

  authorizeRiskAccess: RequestHandler;

  authorizeListAccess: RequestHandler;
}

// 2. Create protected risk router

export const createRiskRouter = (
  dependencies: RiskRouteDependencies,
): Router => {
  const router = Router();

  if (!dependencies) {
    throw new Error("Missing risk dependencies");
  }

  const {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeApplicationAccess,
    authorizeRiskAccess,
    authorizeListAccess,
  } = dependencies;

  // Fail closed if security is unavailable

  const requiredMiddleware = {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeApplicationAccess,
    authorizeRiskAccess,
    authorizeListAccess,
  };

  for (const [name, middleware] of Object.entries(
    requiredMiddleware,
  )) {
    if (typeof middleware !== "function") {
      throw new Error(
        `Missing risk middleware: ${name}`,
      );
    }
  }

  // Verify required service providers

  if (
    typeof dependencies.getApplicationById !==
      "function" ||
    typeof dependencies.getRiskPolicy !==
      "function"
  ) {
    throw new Error(
      "Missing risk service dependencies",
    );
  }

  // Initialize controller

  const controller =
    createRiskController(dependencies);

  // 3. Require authentication for all routes

  router.use(authenticate);

  /**
   * POST /api/v1/risk/calculate
   *
   * Calculate and save risk evaluation.
   * Application ID is supplied in req.body.
   */

  router.post(
    "/calculate",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.calculateRisk,
  );

  /**
   * GET /api/v1/risk
   *
   * Retrieve paginated risk evaluations.
   * Restricted to authorized staff.
   */

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllRiskEvaluations,
  );

  /**
   * GET /api/v1/risk/application/:applicationId
   *
   * Retrieve risk evaluation by application ID.
   */

  router.get(
    "/application/:applicationId",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getRiskByApplicationId,
  );

  /**
   * GET /api/v1/risk/:id
   *
   * Retrieve an individual risk evaluation.
   */

  router.get(
    "/:id",
    authorizeRead,
    authorizeRiskAccess,
    controller.getRiskById,
  );

  return router;
};

// 4. Default export

export default createRiskRouter;