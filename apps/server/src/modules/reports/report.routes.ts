import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import {
  generate,
  getAll,
  getByApplicationId,
  download,
  getById,
} from "./report.controller.js";

const router = Router();

const canManageReports = authorizeRoles("ADMIN", "SUPER_ADMIN");

// All report routes require authentication and admin role.
router.use(authenticate, canManageReports);

// Generate report.
router.post("/", generate);

// Retrieve all reports.
router.get("/", getAll);

// Retrieve reports by application ID.
router.get("/application/:applicationId", getByApplicationId);

// Download report.
router.get("/:reportId/export", download);

// Retrieve report by ID.
router.get("/:reportId", getById);

export default router;
