/**
 * BLUMS - Loan Reports Routes
 * Part B: Decision & Analytics
 */

import { Router, type RequestHandler } from "express";

import { authorizeRoles } from "../auth/role.middleware.js";

import {
  createReportController,
  type ReportControllerDependencies,
} from "./report.controller.js";

// 1. Security and service dependencies

export interface ReportRouteDependencies
  extends ReportControllerDependencies {
  authenticate: RequestHandler;
  authorizeReportAccess: RequestHandler;
}

// 2. Report access middleware

export const authorizeReportAccess: RequestHandler =
  authorizeRoles("ADMIN", "SUPER_ADMIN");

// 3. Create protected report router

export const createReportRouter = (
  dependencies: ReportRouteDependencies,
): Router => {
  const router = Router();

  if (!dependencies) {
    throw new Error("Missing report dependencies");
  }

  const {
    authenticate,
    authorizeReportAccess,
  } = dependencies;

  // Verify required security middleware

  const requiredMiddleware = {
    authenticate,
    authorizeReportAccess,
  };

  for (const [name, middleware] of Object.entries(
    requiredMiddleware,
  )) {
    if (typeof middleware !== "function") {
      throw new Error(
        `Missing report middleware: ${name}`,
      );
    }
  }

  // Verify required service providers

  if (
    typeof dependencies.getAuthenticatedUserId !== "function" ||
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getLoanSummary !== "function"
  ) {
    throw new Error(
      "Missing report service dependencies",
    );
  }

  // Initialize controller

  const controller = createReportController(dependencies);

  // 4. Protect all report endpoints

  router.use(authenticate);
  router.use(authorizeReportAccess);

  // 5. Generate report
  // POST /api/v1/reports

  router.post(
    "/",
    controller.generate,
  );

  // 6. Retrieve all reports
  // GET /api/v1/reports

  router.get(
    "/",
    controller.getAll,
  );

  // 7. Retrieve reports by application ID
  // GET /api/v1/reports/application/:applicationId

  router.get(
    "/application/:applicationId",
    controller.getByApplicationId,
  );

  // 8. Download report
  // GET /api/v1/reports/:reportId/export

  router.get(
    "/:reportId/export",
    controller.download,
  );

  // 9. Retrieve report by ID
  // GET /api/v1/reports/:reportId

router.get(
  "/:reportId",
  controller.getById,
);

  return router;
};

// 10. Default export

export default createReportRouter;