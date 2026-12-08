
/**
 * BLUMS - Eligibility Routes
 * Part B: Decision & Analytics
 */

import {
  Router,
  type RequestHandler,
} from "express";

import {
  createEligibilityController,
} from "./eligibility.controller.js";

import type {
  EligibilityDependencies,
} from "./eligibility.service.js";

// 1. Security and service dependency contract

export interface EligibilityRouteDependencies
  extends EligibilityDependencies {
  authenticate: RequestHandler;

  authorizeWrite: RequestHandler;

  authorizeRead: RequestHandler;

  authorizeApplicationAccess: RequestHandler;

  authorizeEligibilityAccess: RequestHandler;

  authorizeListAccess: RequestHandler;
}

// 2. Create protected eligibility router

export const createEligibilityRouter = (
  dependencies: EligibilityRouteDependencies,
): Router => {
  const router = Router();

  const {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeApplicationAccess,
    authorizeEligibilityAccess,
    authorizeListAccess,
  } = dependencies;

  // Fail closed when security dependencies
  // have not been configured.

  const requiredMiddleware = {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeApplicationAccess,
    authorizeEligibilityAccess,
    authorizeListAccess,
  };

  for (const [name, middleware] of Object.entries(
    requiredMiddleware,
  )) {
    if (typeof middleware !== "function") {
      throw new Error(
        `Missing eligibility middleware: ${name}`,
      );
    }
  }

  if (
    typeof dependencies.getApplicationById !==
      "function" ||
    typeof dependencies.getEligibilityPolicy !==
      "function"
  ) {
    throw new Error(
      "Missing eligibility service dependencies",
    );
  }

  // Initialize controller

  const controller =
    createEligibilityController(dependencies);

  // 3. Require authentication for all routes

  router.use(authenticate);

  /**
   * POST /api/v1/eligibility/calculate
   *
   * Calculate and save loan eligibility.
   *
   * Application ID is supplied in req.body.
   */

  router.post(
    "/calculate",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.calculateEligibility,
  );

  /**
   * GET /api/v1/eligibility
   *
   * Retrieve paginated eligibility records.
   *
   * Restricted to staff with global list access.
   */

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllEligibilities,
  );

  /**
   * GET /api/v1/eligibility/application/:applicationId/latest
   *
   * Retrieve latest eligibility calculation.
   */

  router.get(
    "/application/:applicationId/latest",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getLatestEligibility,
  );

  /**
   * GET /api/v1/eligibility/application/:applicationId/history
   *
   * Retrieve eligibility calculation history.
   */

  router.get(
    "/application/:applicationId/history",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getEligibilityHistory,
  );

  /**
   * GET /api/v1/eligibility/:eligibilityId
   *
   * Retrieve an individual eligibility record.
   */

  router.get(
    "/:eligibilityId",
    authorizeRead,
    authorizeEligibilityAccess,
    controller.getEligibilityById,
  );

  return router;
};

// 4. Default export

export default createEligibilityRouter;
