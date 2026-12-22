import mongoose from "mongoose";
import type { RequestHandler } from "express";

import { LoanApplication } from "../modules/loan-applications/loan-application.model.js";

// Validate that the target loan application exists and is no longer in DRAFT.
export const authorizeApplicationAccess: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const applicationId =
      req.params.applicationId ?? req.body?.applicationId;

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

    const application = await LoanApplication.findById(applicationId)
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
