/**
 * BLUMS - Risk Evaluation Controller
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
  calculateRiskSchema,
  getRiskByIdSchema,
  getRiskByApplicationSchema,
  listRiskEvaluationsSchema,
} from "./risk.validation.js";

import {
  riskService,
  RiskServiceError,
  type RiskDependencies,
} from "./risk.service.js";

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
    throw new RiskServiceError(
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
    message: "Risk evaluation validation failed",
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
  if (error instanceof RiskServiceError) {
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

// 6. Create risk controller

export const createRiskController = (
  dependencies: RiskDependencies,
) => {
  // POST /risk/calculate

  const calculateRisk = withAuthenticatedUser(
    async (req, res, userId) => {
      const validation =
        calculateRiskSchema.safeParse(req.body);

      if (!validation.success) {
        sendValidationError(
          res,
          validation.error,
        );

        return;
      }

      const risk =
        await riskService.createOrUpdateRisk(
          validation.data,
          userId,
          dependencies,
        );

      res.status(200).json({
        success: true,
        message: "Risk evaluated successfully",
        data: risk,
      });
    },
  );

  // GET /risk/:id

  const getRiskById = withAuthenticatedUser(
    async (req, res) => {
      const validation =
        getRiskByIdSchema.safeParse(req.params);

      if (!validation.success) {
        sendValidationError(
          res,
          validation.error,
        );

        return;
      }

      const risk =
        await riskService.getRiskById(
          validation.data.id,
        );

      res.status(200).json({
        success: true,
        message: "Risk evaluation retrieved successfully",
        data: risk,
      });
    },
  );

  // GET /risk/application/:applicationId

  const getRiskByApplicationId =
    withAuthenticatedUser(
      async (req, res) => {
        const validation =
          getRiskByApplicationSchema.safeParse(
            req.params,
          );

        if (!validation.success) {
          sendValidationError(
            res,
            validation.error,
          );

          return;
        }

        const risk =
          await riskService.getRiskByApplicationId(
            validation.data.applicationId,
          );

        res.status(200).json({
          success: true,
          message:
            "Application risk retrieved successfully",
          data: risk,
        });
      },
    );

  // GET /risk

  const getAllRiskEvaluations =
    withAuthenticatedUser(
      async (req, res) => {
        const validation =
          listRiskEvaluationsSchema.safeParse(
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
          await riskService.getAllRiskEvaluations(
            validation.data,
          );

        res.status(200).json({
          success: true,
          message:
            "Risk evaluations retrieved successfully",

          data: result.data,
          pagination: result.pagination,
        });
      },
    );

  // 7. Export controller handlers

  return {
    calculateRisk,
    getRiskById,
    getRiskByApplicationId,
    getAllRiskEvaluations,
  };
};

export type RiskController = ReturnType<
  typeof createRiskController
>;