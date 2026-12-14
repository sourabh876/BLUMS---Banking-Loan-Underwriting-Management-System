/**
 * BLUMS - Eligibility Routes
 * Part B: Decision & Analytics
 */

import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authorizeRoles } from "../auth/role.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";

import { EligibilityModel } from "./eligibility.model.js";
import { createEligibilityController } from "./eligibility.controller.js";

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

// 2. Eligibility record access middleware

const authorizeEligibilityRoles = authorizeRoles(
  "ADMIN",
  "SUPER_ADMIN",
);

export const authorizeEligibilityAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  return authorizeEligibilityRoles(req, res, async (error?: unknown) => {
    if (error) {
      next(error);
      return;
    }

    try {
      const { eligibilityId } = req.params;

      // Validate eligibility ID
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

      // Find eligibility record
      const eligibility = await EligibilityModel
        .findById(eligibilityId)
        .select("applicationId")
        .lean();

      if (!eligibility) {
        res.status(404).json({
          success: false,
          message: "Eligibility record not found.",
        });
        return;
      }

      // Verify associated loan application
      const application = await LoanApplication
        .findById(eligibility.applicationId)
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
  });
};

// 3. Create protected eligibility router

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

  // Verify required security middleware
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

  // Verify required service dependency
  if (
    typeof dependencies.getApplicationById !== "function"
  ) {
    throw new Error(
      "Missing eligibility application provider",
    );
  }

  // Initialize controller
  const controller = createEligibilityController(dependencies);

  // 4. Require authentication for all eligibility routes
  router.use(authenticate);

  // 5. Calculate and save loan eligibility
  // POST /api/v1/eligibility/calculate

  router.post(
    "/calculate",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.calculateEligibility,
  );

  // 6. Retrieve all eligibility records
  // GET /api/v1/eligibility

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllEligibilities,
  );

  // 7. Retrieve latest eligibility calculation
  // GET /api/v1/eligibility/application/:applicationId/latest

  router.get(
    "/application/:applicationId/latest",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getLatestEligibility,
  );

  // 8. Retrieve eligibility calculation history
  // GET /api/v1/eligibility/application/:applicationId/history

  router.get(
    "/application/:applicationId/history",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getEligibilityHistory,
  );

  // 9. Retrieve eligibility record by ID
  // GET /api/v1/eligibility/:eligibilityId

  router.get(
    "/:eligibilityId",
    authorizeRead,
    authorizeEligibilityAccess,
    controller.getEligibilityById,
  );

  return router;
};

// 10. Default export

export default createEligibilityRouter;