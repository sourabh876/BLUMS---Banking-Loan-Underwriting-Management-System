
import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";

import {
  createLoanApplicationHandler,
  listLoanApplicationsHandler,
  getLoanApplicationByIdHandler,
  updateLoanApplicationHandler,
  submitLoanApplicationHandler,
  assignLoanApplicationHandler,
  reviewLoanApplicationHandler
} from "./loan-application.controller.js";

const router = Router();

// All application endpoints require authentication.
router.use(
  ["/loan-applications", "/admin/loan-applications"],
  authenticate
);

// Customer can create an application.
router.post(
  "/loan-applications",
  authorizeRoles("CUSTOMER"),
  createLoanApplicationHandler
);

// Customers and authorized staff can list applications.
router.get(
  "/loan-applications",
  authorizeRoles(
    "CUSTOMER",
    "LOAN_OFFICER",
    "UNDERWRITER",
    "APPROVER",
    "ADMIN",
    "SUPER_ADMIN"
  ),
  listLoanApplicationsHandler
);

// Customers can view their own applications.
// Staff can view applications for their work.
router.get(
  "/loan-applications/:applicationId",
  authorizeRoles(
    "CUSTOMER",
    "LOAN_OFFICER",
    "UNDERWRITER",
    "APPROVER",
    "ADMIN",
    "SUPER_ADMIN"
  ),
  getLoanApplicationByIdHandler
);

// Only customers can update their own drafts.
router.patch(
  "/loan-applications/:applicationId",
  authorizeRoles("CUSTOMER"),
  updateLoanApplicationHandler
);

// Only customers can submit their own drafts.
router.post(
  "/loan-applications/:applicationId/submit",
  authorizeRoles("CUSTOMER"),
  submitLoanApplicationHandler
);



// ADMIN assigns an application to a Loan Officer.
router.patch(
  "/admin/loan-applications/:applicationId/assign",
  authorizeRoles("ADMIN", "SUPER_ADMIN"),
  assignLoanApplicationHandler
);

// Only Loan Officers can perform the initial review.
// The service additionally checks that the application is assigned to them.
router.patch(
  "/loan-applications/:applicationId/review",
  authorizeRoles("LOAN_OFFICER"),
  reviewLoanApplicationHandler
);


export default router;
