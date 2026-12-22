
import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizeRoles } from "../auth/role.middleware.js";

import { uploadDocument } from "./document-upload.middleware.js";

import {
  uploadDocumentHandler,
  listApplicationDocumentsHandler,
  getDocumentByIdHandler,
  verifyDocumentHandler,
  rejectDocumentHandler,
  downloadDocumentHandler,
} from "./document.controller.js";

const router = Router();

router.use(
  ["/loan-applications", "/documents", "/admin/documents"],
  authenticate
);

// Customer uploads their own application documents.
router.post(
  "/loan-applications/:applicationId/documents",
  authorizeRoles("CUSTOMER"),
  uploadDocument.single("document"),
  uploadDocumentHandler
);

// Customer and authorized staff can view document metadata.
router.get(
  "/loan-applications/:applicationId/documents",
  authorizeRoles(
    "CUSTOMER",
    "LOAN_OFFICER",
    "UNDERWRITER",
    "APPROVER",
    "ADMIN",
    "SUPER_ADMIN"
  ),
  listApplicationDocumentsHandler
);

router.get(
  "/documents/:documentId",
  authorizeRoles(
    "CUSTOMER",
    "LOAN_OFFICER",
    "UNDERWRITER",
    "APPROVER",
    "ADMIN",
    "SUPER_ADMIN"
  ),
  getDocumentByIdHandler
);


const canVerifyDocuments = authorizeRoles(
  "LOAN_OFFICER",
  "UNDERWRITER",
  "ADMIN",
  "SUPER_ADMIN"
);

router.patch(
  "/admin/documents/:documentId/verify",
  canVerifyDocuments,
  verifyDocumentHandler
);

router.patch(
  "/admin/documents/:documentId/reject",
  canVerifyDocuments,
  rejectDocumentHandler
);


router.get(
  "/documents/:documentId/download",
  authorizeRoles(
    "CUSTOMER",
    "LOAN_OFFICER",
    "UNDERWRITER",
    "APPROVER",
    "ADMIN",
    "SUPER_ADMIN"
  ),
  downloadDocumentHandler
);



export default router;
