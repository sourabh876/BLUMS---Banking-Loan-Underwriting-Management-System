import {
  Router,
  type RequestHandler,
} from "express";

import {
  createReportController,
  type ReportControllerDependencies,
} from "./report.controller.js";

// 1. Route dependencies
export interface ReportRouteDependencies
  extends ReportControllerDependencies {
  authenticate: RequestHandler;
  authorizeReportAccess: RequestHandler;
}

// 2. Create report router
export const createReportRouter = (
  dependencies: ReportRouteDependencies,
): Router => {
  const router = Router();

  // 3. Verify required dependencies
  if (
    !dependencies ||
    typeof dependencies.authenticate !== "function" ||
    typeof dependencies.authorizeReportAccess !== "function" ||
    typeof dependencies.getAuthenticatedUserId !== "function" ||
    typeof dependencies.getApplicationById !== "function" ||
    typeof dependencies.getLoanSummary !== "function"
  ) {
    throw new Error(
      "Report route dependencies are unavailable",
    );
  }

  const controller =
    createReportController(dependencies);

  // 4. Protect all report endpoints
  router.use(dependencies.authenticate);

  router.use(dependencies.authorizeReportAccess);

  // 5. Generate report
  router.post("/", controller.generate);

  // 6. Get all reports
  router.get("/", controller.getAll);

  // 7. Get reports by application ID
  router.get(
    "/application/:applicationId",
    controller.getByApplicationId,
  );

  // 8. Download report
  router.get(
    "/:reportId/export",
    controller.download,
  );

  // 9. Get report by ID
  router.get(
    "/:reportId",
    controller.getById,
  );

  return router;
};
