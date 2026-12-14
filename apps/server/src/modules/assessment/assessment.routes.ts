import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";

import { LoanApplication } from "../loan-applications/loan-application.model.js";
import { assessmentController } from "./assessment.controller.js";

// 1. Route dependencies
export interface AssessmentRouteDependencies {
  authenticate: RequestHandler;
  authorizeWrite: RequestHandler;
  authorizeRead: RequestHandler;
  authorizeApplicationAccess: RequestHandler;
}

// 2. Validate application access
export const authorizeApplicationAccess: RequestHandler =
  async (req, res, next) => {
    try {
      const applicationId =
        req.params.applicationId ??
        req.body?.applicationId;

      if (
        typeof applicationId !== "string" ||
        !mongoose.isObjectIdOrHexString(applicationId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid application ID.",
        });
        return;
      }

      const application = await LoanApplication
        .findById(applicationId)
        .select("status")
        .lean();

      if (!application) {
        res.status(404).json({
          success: false,
          message: "Loan application not found.",
        });
        return;
      }

      if (application.status === "DRAFT") {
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
  };

// 3. Assessment routes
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

  router.use(authenticate);

  router.post(
    "/:applicationId",
    authorizeWrite,
    authorizeApplicationAccess,
    assessmentController.createOrUpdateAssessment,
  );

router.get(
  "/:applicationId",
  authorizeRead,
  authorizeApplicationAccess,
  assessmentController.getAssessmentByApplicationId,
);

  return router;
};

export default createAssessmentRouter;