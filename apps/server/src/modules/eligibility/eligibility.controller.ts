
/**
 * BLUMS - Eligibility Controller
 * Part B: Decision & Analytics
 */

import type {
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from "express";

import type { ZodError } from "zod";

import {
  calculateEligibilityBodySchema,
  eligibilityIdParamsSchema,
  eligibilityApplicationParamsSchema,
  eligibilityQuerySchema,
  eligibilityHistoryQuerySchema,
} from "./eligibility.validation.js";

import {
  eligibilityService,
  EligibilityServiceError,
  type EligibilityDependencies,
} from "./eligibility.service.js";

// 1. Authenticated request contract

type AuthenticatedRequest = Request & {
  user?: {
    id?: string;
    role?: string;
  };
};

// 2. Extract authenticated user ID

const getUserId = (
  req: AuthenticatedRequest,
): string => {
  const userId = req.user?.id;

  if (
    typeof userId !== "string" ||
    !userId.trim()
  ) {
    throw new EligibilityServiceError(
      "INVALID_ANALYST_ID",
      "Authentication is required",
      401,
    );
  }

  return userId.trim();
};

// 3. Standard validation error response

const sendValidationError = (
  res: Response,
  error: ZodError,
): void => {
  res.status(400).json({
    success: false,
    message: "Eligibility validation failed",
    code: "VALIDATION_ERROR",

    errors: error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    })),
  });
};

// 4. Centralized controller error handling

const handleControllerError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof EligibilityServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      code: error.code,
    });

    return;
  }

  next(error);
};

// 5. Reusable authenticated controller wrapper

type AuthenticatedHandler = (
  req: AuthenticatedRequest,
  res: Response,
  userId: string,
) => Promise<void>;

const withAuthenticatedUser = (
  handler: AuthenticatedHandler,
): RequestHandler => {
  return async (req, res, next) => {
    try {
      const userId = getUserId(req);

      await handler(req, res, userId);
    } catch (error: unknown) {
      handleControllerError(error, res, next);
    }
  };
};

// 6. Create eligibility controller

export const createEligibilityController = (
  dependencies: EligibilityDependencies,
) => {
  // POST /eligibility/calculate

  const calculateEligibility =
    withAuthenticatedUser(
      async (req, res, userId) => {
        const validation =
          calculateEligibilityBodySchema.safeParse(
            req.body,
          );

        if (!validation.success) {
          sendValidationError(
            res,
            validation.error,
          );

          return;
        }

        const eligibility =
          await eligibilityService.createEligibility(
            validation.data,
            userId,
            dependencies,
          );

        res.status(201).json({
          success: true,
          message:
            "Eligibility calculated successfully",
          data: eligibility,
        });
      },
    );

  // GET /eligibility/:eligibilityId

  const getEligibilityById =
    withAuthenticatedUser(
      async (req, res) => {
        const validation =
          eligibilityIdParamsSchema.safeParse(
            req.params,
          );

        if (!validation.success) {
          sendValidationError(
            res,
            validation.error,
          );

          return;
        }

        const eligibility =
          await eligibilityService.getEligibilityById(
            validation.data.eligibilityId,
          );

        res.status(200).json({
          success: true,
          message:
            "Eligibility retrieved successfully",
          data: eligibility,
        });
      },
    );

  // GET /eligibility/application/:applicationId/latest

  const getLatestEligibility =
    withAuthenticatedUser(
      async (req, res) => {
        const validation =
          eligibilityApplicationParamsSchema.safeParse(
            req.params,
          );

        if (!validation.success) {
          sendValidationError(
            res,
            validation.error,
          );

          return;
        }

        const eligibility =
          await eligibilityService.getLatestEligibility(
            validation.data.applicationId,
          );

        res.status(200).json({
          success: true,
          message:
            "Latest eligibility retrieved successfully",
          data: eligibility,
        });
      },
    );

  // GET /eligibility/application/:applicationId/history

  const getEligibilityHistory =
    withAuthenticatedUser(
      async (req, res) => {
        const paramsValidation =
          eligibilityApplicationParamsSchema.safeParse(
            req.params,
          );

        if (!paramsValidation.success) {
          sendValidationError(
            res,
            paramsValidation.error,
          );

          return;
        }

        const queryValidation =
          eligibilityHistoryQuerySchema.safeParse(
            req.query,
          );

        if (!queryValidation.success) {
          sendValidationError(
            res,
            queryValidation.error,
          );

          return;
        }

        const result =
          await eligibilityService.getEligibilityHistory(
            paramsValidation.data.applicationId,
            queryValidation.data,
          );

        res.status(200).json({
          success: true,
          message:
            "Eligibility history retrieved successfully",
          data: result.data,
          pagination: result.pagination,
        });
      },
    );

  // GET /eligibility

  const getAllEligibilities =
    withAuthenticatedUser(
      async (req, res) => {
        const validation =
          eligibilityQuerySchema.safeParse(
            req.query,
          );

        if (!validation.success) {
          sendValidationError(
            res,
            validation.error,
          );

          return;
        }

        const result =
          await eligibilityService.getAllEligibilities(
            validation.data,
          );

        res.status(200).json({
          success: true,
          message:
            "Eligibility records retrieved successfully",
          data: result.data,
          pagination: result.pagination,
        });
      },
    );

  // Export controller handlers

  return {
    calculateEligibility,
    getEligibilityById,
    getLatestEligibility,
    getEligibilityHistory,
    getAllEligibilities,
  };
};

export type EligibilityController = ReturnType<
  typeof createEligibilityController
>;
