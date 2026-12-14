/**
 * BLUMS - Risk Evaluation Routes
 * Part B: Decision & Analytics
 */

import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { authorizeRoles } from "../auth/role.middleware.js";
import { LoanApplication } from "../loan-applications/loan-application.model.js";

import { createRiskController } from "./risk.controller.js";

import {
  riskService,
  RiskServiceError,
  type RiskDependencies,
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

// 2. Risk record access middleware

const authorizeRiskRoles = authorizeRoles(
  "ADMIN",
  "SUPER_ADMIN",
);

export const authorizeRiskAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  return authorizeRiskRoles(req, res, async (error?: unknown) => {
    if (error) {
      next(error);
      return;
    }

    try {
      const { id } = req.params;

      // Validate risk record ID
      if (
        typeof id !== "string" ||
        !mongoose.isObjectIdOrHexString(id)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid risk evaluation ID.",
        });
        return;
      }

      // Retrieve risk evaluation
      const risk = await riskService.getRiskById(id);

      // Verify associated loan application
      const application = await LoanApplication
        .findById(risk.applicationId)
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
  });
};

// 3. Create protected risk router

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

  // Verify required security middleware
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

 // Verify required application provider
if (
  typeof dependencies.getApplicationById !== "function"
) {
  throw new Error(
    "Missing risk application provider",
  );
}

  // Initialize controller
  const controller = createRiskController(dependencies);

  // 4. Require authentication for all risk routes
  router.use(authenticate);

  // 5. Calculate and save risk evaluation
  // POST /api/v1/risk/calculate

  router.post(
    "/calculate",
    authorizeWrite,
    authorizeApplicationAccess,
    controller.calculateRisk,
  );

  // 6. Retrieve all risk evaluations
  // GET /api/v1/risk

  router.get(
    "/",
    authorizeRead,
    authorizeListAccess,
    controller.getAllRiskEvaluations,
  );

  // 7. Retrieve risk evaluation by application ID
  // GET /api/v1/risk/application/:applicationId

  router.get(
    "/application/:applicationId",
    authorizeRead,
    authorizeApplicationAccess,
    controller.getRiskByApplicationId,
  );

  // 8. Retrieve individual risk evaluation
  // GET /api/v1/risk/:id

  router.get(
    "/:id",
    authorizeRead,
    authorizeRiskAccess,
    controller.getRiskById,
  );

  return router;
};

// 9. Default export

export default createRiskRouter;