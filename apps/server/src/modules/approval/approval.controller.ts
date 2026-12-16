import type { Request, Response, NextFunction } from "express";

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
} from "./approval.service.js";

type AsyncHandler = (req: Request, res: Response) => Promise<void>;

const asyncHandler = (handler: AsyncHandler) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    void handler(req, res).catch(next);
  };
};

const getUserId = (req: Request): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new ApprovalServiceError(
      "UNAUTHENTICATED",
      "Authentication required",
      401
    );
  }

  return userId;
};

// POST /api/v1/approval
export const createApproval = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const input = approvalInputSchema.parse(req.body);
  const data = await approvalService.createApproval(input, userId);

  res.status(201).json({
    success: true,
    message: "Approval initiated successfully",
    data,
  });
});

// PATCH /api/v1/approval/:id/review
export const startReview = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { id } = approvalIdParamsSchema.parse(req.params);
  const { remarks } = approvalReviewSchema.parse(req.body ?? {});

  const data = await approvalService.startApprovalReview(
    id,
    userId,
    undefined,
    remarks
  );

  res.status(200).json({
    success: true,
    message: "Approval review started successfully",
    data,
  });
});

// PATCH /api/v1/approval/:id/decision
export const updateDecision = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { id } = approvalIdParamsSchema.parse(req.params);
  const input = approvalDecisionSchema.parse(req.body);

  const data = await approvalService.updateApprovalDecision(
    id,
    input,
    userId
  );

  res.status(200).json({
    success: true,
    message: "Approval decision updated successfully",
    data,
  });
});

// GET /api/v1/approval/:id
export const getApprovalById = asyncHandler(async (req, res) => {
  getUserId(req);
  const { id } = approvalIdParamsSchema.parse(req.params);
  const data = await approvalService.getApprovalById(id);

  res.status(200).json({
    success: true,
    data,
  });
});

// GET /api/v1/approval/application/:applicationId
export const getApprovalByApplicationId = asyncHandler(async (req, res) => {
  getUserId(req);
  const { applicationId } = approvalApplicationParamsSchema.parse(req.params);
  const data = await approvalService.getApprovalByApplicationId(applicationId);

  res.status(200).json({
    success: true,
    data,
  });
});

// GET /api/v1/approval
export const getAllApprovals = asyncHandler(async (req, res) => {
  getUserId(req);
  const query = approvalQuerySchema.parse(req.query);
  const result = await approvalService.getAllApprovals(query);

  res.status(200).json({
    success: true,
    ...result,
  });
});
