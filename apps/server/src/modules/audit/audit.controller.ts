
import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "@blums/shared";
import mongoose from "mongoose";
import { User } from "../users/user.model.js";
import { AuditLog } from "./audit-log.model.js";
import {
  listAuditLogsSchema,
  userAuditLogsParamsSchema,
} from "./audit.validation.js";

// Keep this helper alongside your existing controller functions.
const applyAuditVisibility = async (
  filters: Record<string, unknown>,
  role: UserRole
): Promise<void> => {
  if (role === "SUPER_ADMIN") {
    return;
  }

  const superAdmins = await User.find({
    role: "SUPER_ADMIN",
  })
    .select("_id")
    .lean();

  const superAdminIds = superAdmins.map(
    (user) => user._id
  );

  filters.$and = [
    ...(Array.isArray(filters.$and) ? filters.$and : []),

    // ADMIN cannot see actions performed by SUPER_ADMIN.
    {
      performedBy: {
        $nin: superAdminIds,
      },
    },

    // ADMIN cannot see audit events targeting SUPER_ADMIN users.
    {
      $nor: [
        {
          targetType: "USER",
          targetId: {
            $in: superAdminIds,
          },
        },
      ],
    },
  ];
};



// Reusable date filter.
// Date-only toDate values include the entire UTC calendar day.
const addDateFilter = (
  filters: Record<string, unknown>,
  fromDate?: string,
  toDate?: string
): void => {
  if (!fromDate && !toDate) return;

  const createdAt: Record<string, Date> = {};

  if (fromDate) {
    createdAt.$gte = new Date(fromDate);
  }

  if (toDate) {
    const endDate = new Date(toDate);

    if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      endDate.setUTCHours(23, 59, 59, 999);
    }

    createdAt.$lte = endDate;
  }

  filters.createdAt = createdAt;
};

// Reusable function to retrieve audit logs.
const getAuditLogs = async (
  filters: Record<string, unknown>,
  page: number,
  limit: number
) => {
  const skip = (page - 1) * limit;

  const [logs, totalRecords] = await Promise.all([
    AuditLog.find(filters)
      .select(
        "action performedBy targetUser reason previousValue newValue ipAddress userAgent createdAt"
      )
      .populate("performedBy", "firstName lastName email role")
      .populate("targetUser", "firstName lastName email role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    AuditLog.countDocuments(filters),
  ]);

  return {
    logs,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
      hasNextPage: page * limit < totalRecords,
      hasPreviousPage: page > 1,
    },
  };
};

// GET /api/v1/admin/audit-logs
export const listAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validation = listAuditLogsSchema.safeParse(req.query);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid audit log filters.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const {
      page,
      limit,
      action,
      targetUser,
      performedBy,
      fromDate,
      toDate,
    } = validation.data;

    const filters: Record<string, unknown> = {};

    if (action) filters.action = action;
    if (targetUser) filters.targetUser = targetUser;
    if (performedBy) filters.performedBy = performedBy;

    addDateFilter(filters, fromDate, toDate);

    await applyAuditVisibility(
      filters,
      req.authUser.role
    );

    const result = await getAuditLogs(
      filters,
      page,
      limit
    );

    res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/admin/users/:userId/audit-logs

export const listUserAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validation = userAuditLogsParamsSchema.safeParse(
      req.params
    );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const { userId } = validation.data;

    const user = await User.findById(userId)
      .select("role")
      .lean();

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    // ADMIN cannot access SUPER_ADMIN audit history.
    if (
      req.authUser.role === "ADMIN" &&
      user.role === "SUPER_ADMIN"
    ) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    const queryValidation = listAuditLogsSchema.safeParse(
      req.query
    );

    if (!queryValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid audit log filters.",
        errors: queryValidation.error.flatten(),
      });
      return;
    }

    const {
      page,
      limit,
      action,
      performedBy,
      fromDate,
      toDate,
    } = queryValidation.data;

    const filters: Record<string, unknown> = {
      targetType: "USER",
      targetId: new mongoose.Types.ObjectId(userId),
    };

    if (action) {
      filters.action = action;
    }

    if (performedBy) {
      filters.performedBy = performedBy;
    }

    addDateFilter(filters, fromDate, toDate);

    await applyAuditVisibility(
      filters,
      req.authUser.role
    );

    const result = await getAuditLogs(
      filters,
      page,
      limit
    );

    res.status(200).json({
      success: true,
      message: "User audit history retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

