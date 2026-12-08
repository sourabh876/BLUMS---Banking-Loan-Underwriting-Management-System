import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  approvalInputSchema,
  approvalDecisionSchema,
  approvalIdParamsSchema,
  approvalApplicationParamsSchema,
  approvalQuerySchema,
  approvalReviewSchema,
} from "./approval.validation.js";

import {
  approvalService,
  ApprovalServiceError,
  type ApprovalDependencies,
} from "./approval.service.js";

// 1. Controller dependencies

export interface ApprovalControllerDependencies
  extends ApprovalDependencies {
  getAuthenticatedUserId: (
    req: Request,
  ) => string | undefined;
}

// 2. Async request handler

type AsyncHandler = (
  req: Request,
  res: Response,
) => Promise<void>;

const asyncHandler = (handler: AsyncHandler) => {
  return (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    void handler(req, res).catch(next);
  };
};

// 3. Create approval controller

export const createApprovalController = (
  dependencies: ApprovalControllerDependencies,
) => {
  // Retrieve authenticated user

  const getUserId = (req: Request): string => {
    const userId =
      dependencies.getAuthenticatedUserId(req);

    if (!userId) {
      throw new ApprovalServiceError(
        "UNAUTHENTICATED",
        "Authentication required",
        401,
      );
    }

    return userId;
  };

  // 4. Initiate approval

  const createApproval = asyncHandler(
    async (req, res) => {
      const userId = getUserId(req);

      const input = approvalInputSchema.parse(
        req.body,
      );

      const data =
        await approvalService.createApproval(
          input,
          userId,
          dependencies,
        );

      res.status(201).json({
        success: true,
        message: "Approval initiated successfully",
        data,
      });
    },
  );

  // 5. Start or resume review

  const startReview = asyncHandler(
    async (req, res) => {
      const userId = getUserId(req);

      const { id } =
        approvalIdParamsSchema.parse(req.params);

      const { remarks } =
        approvalReviewSchema.parse(req.body ?? {});

      const data =
        await approvalService.startApprovalReview(
          id,
          userId,
          dependencies,
          remarks,
        );

      res.status(200).json({
        success: true,
        message: "Approval review started successfully",
        data,
      });
    },
  );

  // 6. Update approval decision

  const updateDecision = asyncHandler(
    async (req, res) => {
      const userId = getUserId(req);

      const { id } =
        approvalIdParamsSchema.parse(req.params);

      const input =
        approvalDecisionSchema.parse(req.body);

      const data =
        await approvalService.updateApprovalDecision(
          id,
          input,
          userId,
          dependencies,
        );

      res.status(200).json({
        success: true,
        message: "Approval decision updated successfully",
        data,
      });
    },
  );

  // 7. Retrieve approval by ID

  const getApprovalById = asyncHandler(
    async (req, res) => {
      getUserId(req);

      const { id } =
        approvalIdParamsSchema.parse(req.params);

      const data =
        await approvalService.getApprovalById(id);

      res.status(200).json({
        success: true,
        data,
      });
    },
  );

  // 8. Retrieve approval by application ID

  const getApprovalByApplicationId = asyncHandler(
    async (req, res) => {
      getUserId(req);

      const { applicationId } =
        approvalApplicationParamsSchema.parse(
          req.params,
        );

      const data =
        await approvalService.getApprovalByApplicationId(
          applicationId,
        );

      res.status(200).json({
        success: true,
        data,
      });
    },
  );

  // 9. Retrieve all approvals

  const getAllApprovals = asyncHandler(
    async (req, res) => {
      getUserId(req);

      const query =
        approvalQuerySchema.parse(req.query);

      const result =
        await approvalService.getAllApprovals(query);

      res.status(200).json({
        success: true,
        ...result,
      });
    },
  );

  // 10. Export controller handlers

  return {
    createApproval,
    startReview,
    updateDecision,
    getApprovalById,
    getApprovalByApplicationId,
    getAllApprovals,
  };
};