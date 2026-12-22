
import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";

import {
  createLoanProductHandler,
  listLoanProductsHandler,
  getLoanProductByIdHandler,
  updateLoanProductHandler,
  updateLoanProductStatusHandler,
  archiveLoanProductHandler,
} from "./loan-product.controller.js";

const router = Router();

// All loan product routes require authentication.
router.use(
  ["/loan-products", "/admin/loan-products"],
  authenticate
);

// READ: All authorized application roles.
const canViewLoanProducts = authorizeRoles(
  "SUPER_ADMIN",
  "ADMIN",
  "LOAN_OFFICER",
  "UNDERWRITER",
  "APPROVER",
  "CUSTOMER"
);

// WRITE: Only administrators.
const canManageLoanProducts = authorizeRoles(
  "SUPER_ADMIN",
  "ADMIN"
);

// List loan products.
router.get(
  "/loan-products",
  canViewLoanProducts,
  listLoanProductsHandler
);

// Get a specific loan product.
router.get(
  "/loan-products/:productId",
  canViewLoanProducts,
  getLoanProductByIdHandler
);

// Create a loan product.
router.post(
  "/admin/loan-products",
  canManageLoanProducts,
  createLoanProductHandler
);

// Update product details.
router.patch(
  "/admin/loan-products/:productId",
  canManageLoanProducts,
  updateLoanProductHandler
);

// Activate or deactivate a product.
router.patch(
  "/admin/loan-products/:productId/status",
  canManageLoanProducts,
  updateLoanProductStatusHandler
);

// Archive a product.
router.patch(
  "/admin/loan-products/:productId/archive",
  canManageLoanProducts,
  archiveLoanProductHandler
);

export default router;
