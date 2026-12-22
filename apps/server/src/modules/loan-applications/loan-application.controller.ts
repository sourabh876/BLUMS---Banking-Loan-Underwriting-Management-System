
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import {
  createLoanApplicationSchema,
  updateLoanApplicationSchema,
  loanApplicationParamsSchema,
  listLoanApplicationsSchema,
  submitLoanApplicationSchema,
  assignLoanApplicationSchema,
  reviewLoanApplicationSchema
} from "./loan-application.validation.js";

import {
  createLoanApplication,
  listLoanApplications,
  getLoanApplicationById,
  updateLoanApplication,
  submitLoanApplication,
  LoanApplicationServiceError,
  assignLoanApplication,
  reviewLoanApplication
} from "./loan-application.service.js";

// CREATE APPLICATION
// POST /api/v1/loan-applications
export const createLoanApplicationHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validation = createLoanApplicationSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application details.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const application = await createLoanApplication(
      validation.data,
      req.authUser.id,
      req
    );

    res.status(201).json({
      success: true,
      message: "Loan application draft created successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "Application number already exists. Please try again.",
      });
      return;
    }

    next(error);
  }
};

// LIST APPLICATIONS
// GET /api/v1/loan-applications
export const listLoanApplicationsHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validation = listLoanApplicationsSchema.safeParse(req.query);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application filters.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const { page, limit, search, status } = validation.data;

    const filters: Record<string, unknown> = {};

    if (req.authUser.role === "CUSTOMER") {
      filters.applicantId = req.authUser.id;
    }

    if (status) {
      filters.status = status;
    } else if (req.authUser.role !== "CUSTOMER") {
      // Staff should not see incomplete customer drafts by default.
      filters.status = { $ne: "DRAFT" };
    }

    if (search) {
      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filters.applicationNumber = {
        $regex: escapedSearch,
        $options: "i",
      };
    }

    const result = await listLoanApplications(
      filters,
      page,
      limit
    );

    res.status(200).json({
      success: true,
      message: "Loan applications retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// GET APPLICATION BY ID
// GET /api/v1/loan-applications/:applicationId
export const getLoanApplicationByIdHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validation = loanApplicationParamsSchema.safeParse(
      req.params
    );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application ID.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const applicantId =
      req.authUser.role === "CUSTOMER"
        ? req.authUser.id
        : undefined;

    const application = await getLoanApplicationById(
      validation.data.applicationId,
      applicantId
    );

    res.status(200).json({
      success: true,
      message: "Loan application retrieved successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
};

// UPDATE DRAFT APPLICATION
// PATCH /api/v1/loan-applications/:applicationId
export const updateLoanApplicationHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const paramsValidation = loanApplicationParamsSchema.safeParse(
      req.params
    );

    if (!paramsValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application ID.",
        errors: paramsValidation.error.flatten(),
      });
      return;
    }

    const bodyValidation = updateLoanApplicationSchema.safeParse(
      req.body
    );

    if (!bodyValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application details.",
        errors: bodyValidation.error.flatten(),
      });
      return;
    }

    const application = await updateLoanApplication(
      paramsValidation.data.applicationId,
      req.authUser.id,
      bodyValidation.data,
      req
    );

    res.status(200).json({
      success: true,
      message: "Loan application updated successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
};

// SUBMIT APPLICATION
// POST /api/v1/loan-applications/:applicationId/submit
export const submitLoanApplicationHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const paramsValidation = loanApplicationParamsSchema.safeParse(
      req.params
    );

    if (!paramsValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application ID.",
        errors: paramsValidation.error.flatten(),
      });
      return;
    }

    const bodyValidation = submitLoanApplicationSchema.safeParse(
      req.body ?? {}
    );

    if (!bodyValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid submission request.",
        errors: bodyValidation.error.flatten(),
      });
      return;
    }

    const application = await submitLoanApplication(
      paramsValidation.data.applicationId,
      req.authUser.id,
      req
    );

    res.status(200).json({
      success: true,
      message: "Loan application submitted successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
};



// ASSIGN APPLICATION
// PATCH /api/v1/admin/loan-applications/:applicationId/assign
export const assignLoanApplicationHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const paramsValidation = loanApplicationParamsSchema.safeParse(
      req.params
    );

    if (!paramsValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application ID.",
        errors: paramsValidation.error.flatten(),
      });
      return;
    }

    const bodyValidation = assignLoanApplicationSchema.safeParse(
      req.body
    );

    if (!bodyValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid assignment details.",
        errors: bodyValidation.error.flatten(),
      });
      return;
    }

    const application = await assignLoanApplication(
      paramsValidation.data.applicationId,
      bodyValidation.data.assignedTo,
      req.authUser.id,
      req
    );

    res.status(200).json({
      success: true,
      message: "Loan application assigned successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
};

// REVIEW APPLICATION
// PATCH /api/v1/loan-applications/:applicationId/review
export const reviewLoanApplicationHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const paramsValidation = loanApplicationParamsSchema.safeParse(
      req.params
    );

    if (!paramsValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid loan application ID.",
        errors: paramsValidation.error.flatten(),
      });
      return;
    }

    const bodyValidation = reviewLoanApplicationSchema.safeParse(
      req.body
    );

    if (!bodyValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid review details.",
        errors: bodyValidation.error.flatten(),
      });
      return;
    }

    const application = await reviewLoanApplication(
      paramsValidation.data.applicationId,
      req.authUser.id,
      bodyValidation.data,
      req
    );

    res.status(200).json({
      success: true,
      message: "Loan application review updated successfully.",
      data: application,
    });
  } catch (error) {
    if (error instanceof LoanApplicationServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
};
