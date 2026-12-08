
/**
 * BLUMS - Financial Assessment Routes
 * Part B: Decision & Analytics
 */

import {
  Router,
  type RequestHandler,
} from "express";

import {
  assessmentController,
} from "./assessment.controller.js";

// 1. Security middleware contract
export interface AssessmentRouteDependencies {
  authenticate: RequestHandler;
  authorizeWrite: RequestHandler;
  authorizeRead: RequestHandler;
  authorizeApplicationAccess: RequestHandler;
}

// 2. Create protected assessment router
export const createAssessmentRouter = (
  dependencies: AssessmentRouteDependencies,
): Router => {
  const router = Router();

  const {
    authenticate,
    authorizeWrite,
    authorizeRead,
    authorizeApplicationAccess,
  } = dependencies;

  // 3. Require authentication for all assessment routes
  router.use(authenticate);

  /**
   * POST /api/v1/assessment/:applicationId
   *
   * Create or update a financial assessment.
   * Access: Authorized Credit Analyst.
   */
  router.post(
    "/:applicationId",
    authorizeWrite,
    authorizeApplicationAccess,
    assessmentController.createOrUpdateAssessment,
  );

  /**
   * GET /api/v1/assessment/:applicationId
   *
   * Retrieve an existing financial assessment.
   * Access: Authorized staff.
   */
  router.get(
    "/:applicationId",
    authorizeRead,
    authorizeApplicationAccess,
    assessmentController.getAssessmentByApplicationId,
  );

  return router;
};

// 4. Default export
export default createAssessmentRouter;
