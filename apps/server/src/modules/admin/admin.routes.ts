import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";
import { createStaffUser } from "../users/user.controller.js";
import {getUserById , listUsers, updateUserStatus, updateUserRole, archiveUser, restoreArchivedUser } from "./admin.controller.js";
import {
  listAuditLogs,
  listUserAuditLogs,
} from "../audit/audit.controller.js";


const router = Router();


router.get(
  "/users/:userId",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  getUserById
);

router.patch(
  "/users/:userId/status",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  updateUserStatus
);

router.post(
  "/users",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  createStaffUser
);

router.get(
  "/users",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  listUsers
);

router.get(
  "/users/:userId",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  getUserById
);

router.patch(
  "/users/:userId/status",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  updateUserStatus
);


router.patch(
  "/users/:userId/role",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  updateUserRole
);

router.patch(
  "/users/:userId/archive",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  archiveUser
);

router.patch(
  "/users/:userId/restore",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  restoreArchivedUser
);

router.get(
  "/audit-logs",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  listAuditLogs
);

router.get(
  "/users/:userId/audit-logs",
  authenticate,
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  listUserAuditLogs
);


export default router;