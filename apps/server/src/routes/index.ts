
/**
 * BLUMS - Central API Router
 * Banking Loan Underwriting Management System
 */

import { Router, type RequestHandler } from "express";

import healthRoutes from "../modules/health/health.routes.js";

import {
  createAssessmentRouter,
  type AssessmentRouteDependencies,
} from "../modules/assessment/assessment.routes.js";

// API security dependencies
export interface ApiRouteDependencies {
  assessment?: AssessmentRouteDependencies;
}

// Fail-closed middleware until security integration
const securityUnavailable: RequestHandler = (
  _req,
  res,
): void => {
  res.status(503).json({
    success: false,
    message:
      "Financial assessment security integration is pending",
    code: "SECURITY_INTEGRATION_PENDING",
  });
};

// Create central API router
export const createApiRouter = (
  dependencies: ApiRouteDependencies = {},
): Router => {
  const router = Router();

  // API welcome endpoint
  router.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome to BLUMS API",
    });
  });

  // Health module
  router.use("/health", healthRoutes);

  // Part B: Financial Assessment module
  if (dependencies.assessment) {
    router.use(
      "/assessment",
      createAssessmentRouter(
        dependencies.assessment,
      ),
    );
  } else {
    router.use(
      "/assessment",
      securityUnavailable,
    );
  }

  // Future modules will be registered here:
  // Part A: Auth, Users, Loans, Applications,
  // Documents, Notifications, Audit, Admin

  // Part B: Eligibility, Risk, Approval, Reports

  return router;
};

export default createApiRouter;
