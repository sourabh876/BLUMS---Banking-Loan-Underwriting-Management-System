import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import { authorizeApplicationAccess } from "../../middlewares/application-access.middleware.js";
import {
  createOrUpdateAssessment,
  getAssessmentByApplicationId,
} from "./assessment.controller.js";

const router = Router();

const canManageAssessments = authorizeRoles("ADMIN", "SUPER_ADMIN");

// All financial assessment routes require authentication.
router.use(authenticate);

// Create or update financial assessment for a loan application.
router.post(
  "/:applicationId",
  canManageAssessments,
  authorizeApplicationAccess,
  createOrUpdateAssessment
);

// Get financial assessment by application ID.
router.get(
  "/:applicationId",
  canManageAssessments,
  authorizeApplicationAccess,
  getAssessmentByApplicationId
);

export default router;
