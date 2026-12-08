
/**
 * BLUMS - Financial Assessment Controller
 * Part B: Decision & Analytics
 */

import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  validateCreateAssessment,
  validateGetAssessment,
} from "./assessment.validation.js";

import {
  assessmentService,
  AssessmentServiceError,
} from "./assessment.service.js";

// 1. Authenticated request contract
type AuthenticatedRequest = Request & {
  user?: {
    id?: string;
    role?: string;
  };
};

// 2. Extract authenticated analyst ID
const getAnalystId = (
  req: AuthenticatedRequest,
): string | null => {
  const analystId = req.user?.id;

  if (
    typeof analystId !== "string" ||
    !analystId.trim()
  ) {
    return null;
  }

  return analystId.trim();
};

// 3. Centralized controller error handling
const handleControllerError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof AssessmentServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      code: error.code,
    });

    return;
  }

  // Forward unexpected errors to global middleware
  next(error);
};

// 4. Create or update financial assessment
export const createOrUpdateAssessment = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Verify authenticated analyst
    const analystId = getAnalystId(req);

    if (!analystId) {
      res.status(401).json({
        success: false,
        message: "Authentication is required",
        code: "UNAUTHORIZED",
      });

      return;
    }

    // Validate route parameters and request body
    const validation = validateCreateAssessment(
      req.params,
      req.body,
    );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Financial assessment validation failed",
        code: "VALIDATION_ERROR",
        errors: validation.error.issues.map(
          (issue) => ({
            field: issue.path.map(String).join("."),
            message: issue.message,
          }),
        ),
      });

      return;
    }

    // Execute financial assessment
    const assessment =
      await assessmentService.createOrUpdateAssessment(
        validation.data,
        analystId,
      );

    // Return standardized response
    res.status(200).json({
      success: true,
      message: "Financial assessment saved successfully",
      data: assessment,
    });
  } catch (error: unknown) {
    handleControllerError(error, res, next);
  }
};

// 5. Retrieve assessment by application ID
export const getAssessmentByApplicationId = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Verify authenticated user
    const userId = getAnalystId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication is required",
        code: "UNAUTHORIZED",
      });

      return;
    }

    // Validate application ID
    const validation = validateGetAssessment(
      req.params,
    );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid application ID",
        code: "VALIDATION_ERROR",
        errors: validation.error.issues.map(
          (issue) => ({
            field: issue.path.map(String).join("."),
            message: issue.message,
          }),
        ),
      });

      return;
    }

    // Retrieve assessment from database
    const assessment =
      await assessmentService.getAssessmentByApplicationId(
        validation.data.params.applicationId,
      );

    res.status(200).json({
      success: true,
      message: "Financial assessment retrieved successfully",
      data: assessment,
    });
  } catch (error: unknown) {
    handleControllerError(error, res, next);
  }
};

// 6. Export controller functions
export const assessmentController = {
  createOrUpdateAssessment,
  getAssessmentByApplicationId,
};
