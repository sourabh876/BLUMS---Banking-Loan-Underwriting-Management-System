import mongoose from "mongoose";
import type { RequestHandler } from "express";
import { z } from "zod";
import { USER_ROLES, USER_STATUSES } from "@blums/shared";
import { User } from "../users/user.model.js";
import { updateUserStatusSchema, updateUserRoleSchema, archiveUserSchema, restoreUserSchema } from "./admin.validation.js";
import { RefreshSession } from "../auth/refresh-session.model.js";
import { createAuditLog } from "../audit/audit-log.service.js";

const listUsersSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
});

const escapeRegex = (value: string): string =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listUsers: RequestHandler = async (req, res) => {
    const validation = listUsersSchema.safeParse(req.query);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid query parameters.",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    const { page, limit, search, role, status } = validation.data;

    const filters: Record<string, unknown> = {};

    if (role) {
        filters.role = role;
    }

    if (status) {
        filters.status = status ?? { $ne: "ARCHIVED" };
    }

    if (search) {
        const safeSearch = escapeRegex(search);

        filters.$or = [
            { firstName: { $regex: safeSearch, $options: "i" } },
            { lastName: { $regex: safeSearch, $options: "i" } },
            { email: { $regex: safeSearch, $options: "i" } },
        ];
    }

    // ADMIN users cannot view SUPER_ADMIN accounts.
    if (req.authUser?.role === "ADMIN") {
        filters.role = role
            ? role === "SUPER_ADMIN"
                ? { $in: [] }
                : role
            : { $ne: "SUPER_ADMIN" };
    }

    const skip = (page - 1) * limit;

    const [users, totalUsers] = await Promise.all([
        User.find(filters)
            .select(
                "firstName lastName email role status isEmailVerified lastLoginAt createdAt"
            )
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        User.countDocuments(filters),
    ]);

    const totalPages = Math.ceil(totalUsers / limit);

    return res.status(200).json({
        success: true,
        message: "Users retrieved successfully.",
        data: {
            users,
            pagination: {
                currentPage: page,
                pageSize: limit,
                totalUsers,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        },
    });
};


export const getUserById: RequestHandler = async (req, res) => {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid user ID.",
        });
    }

    const user = await User.findById(userId)
        .select(
            "firstName lastName email role status isEmailVerified lastLoginAt createdAt updatedAt"
        )
        .lean();

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found.",
        });
    }

    if (
        req.authUser?.role === "ADMIN" &&
        user.role === "SUPER_ADMIN"
    ) {
        return res.status(403).json({
            success: false,
            message: "You cannot view this account.",
        });
    }

    return res.status(200).json({
        success: true,
        message: "User details retrieved successfully.",
        data: { user },
    });
};


export const updateUserStatus: RequestHandler = async (req, res, next) => {
    try {
        const { userId } = req.params;

        if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID.",
            });
        }

        const validation = updateUserStatusSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid account status.",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const { status } = validation.data;

        if (req.authUser?.id === userId) {
            return res.status(403).json({
                success: false,
                message: "You cannot change your own account status.",
            });
        }

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        if (
            req.authUser?.role === "ADMIN" &&
            user.role === "SUPER_ADMIN"
        ) {
            return res.status(403).json({
                success: false,
                message: "You cannot modify a SUPER_ADMIN account.",
            });
        }

        if (user.role === "SUPER_ADMIN") {
            return res.status(403).json({
                success: false,
                message: "SUPER_ADMIN accounts cannot be modified through this endpoint.",
            });
        }

        // Archived users must be restored before changing their status.
        if (user.status === "ARCHIVED") {
            return res.status(400).json({
                success: false,
                message: "Restore the archived user before changing their status.",
            });
        }

        if (user.status === status) {
            return res.status(200).json({
                success: true,
                message: `User is already ${status}.`,
                data: {
                    userId: user.id,
                    status: user.status,
                },
            });
        }

        const previousStatus = user.status;
        const session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                user.status = status;

                await user.save({ session });

                // Revoke refresh sessions when the account becomes unavailable.
                if (status !== "ACTIVE") {
                    await RefreshSession.updateMany(
                        {
                            userId: user._id,
                            revokedAt: null,
                        },
                        {
                            $set: { revokedAt: new Date() },
                        },
                        { session }
                    );
                }

                // Create an audit log for the status change.
                await createAuditLog({
                    action: "USER_STATUS_UPDATED",
                    performedBy: req.authUser!.id,
                    targetType: "USER",
                    targetId: userId,
                    previousValue: {
                        status: previousStatus,
                    },
                    newValue: {
                        status,
                    },
                    request: req,
                    session,
                });
            });
        } finally {
            await session.endSession();
        }

        return res.status(200).json({
            success: true,
            message: `User account ${status.toLowerCase()} successfully.`,
            data: {
                userId: user.id,
                status: user.status,
            },
        });
    } catch (error) {
        return next(error);
    }
};




export const updateUserRole: RequestHandler = async (req, res, next) => {
    try {
        const { userId } = req.params;

        if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID.",
            });
        }


        const validation = updateUserRoleSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user role.",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const { role } = validation.data;

        if (req.authUser?.id === userId) {
            return res.status(403).json({
                success: false,
                message: "You cannot change your own role.",
            });
        }

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        if (user.role === "SUPER_ADMIN") {
            return res.status(403).json({
                success: false,
                message: "SUPER_ADMIN accounts cannot be modified through this endpoint.",
            });
        }

        if (
            req.authUser?.role === "ADMIN" &&
            user.role === "ADMIN"
        ) {
            return res.status(403).json({
                success: false,
                message: "ADMIN cannot modify another ADMIN account.",
            });
        }

        if (user.status === "ARCHIVED") {
            return res.status(400).json({
                success: false,
                message: "Restore the archived user before changing their role.",
            });
        }

        if (user.role === role) {
            return res.status(200).json({
                success: true,
                message: `User already has the ${role} role.`,
                data: {
                    userId: user.id,
                    role: user.role,
                },
            });
        }

        const previousRole = user.role;

        const session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                user.role = role;

                await user.save({ session });

                // Revoke existing sessions after a permission change.
                await RefreshSession.updateMany(
                    {
                        userId: user._id,
                        revokedAt: null,
                    },
                    {
                        $set: { revokedAt: new Date() },
                    },
                    { session }
                );

                // Record the role change.
                await createAuditLog({
                    action: "USER_ROLE_UPDATED",
                    performedBy: req.authUser!.id,
                    targetType: "USER",
                    targetId: userId,
                    previousValue: {
                        role: previousRole,
                    },
                    newValue: {
                        role,
                    },
                    request: req,
                    session,
                });
            });
        } finally {
            await session.endSession();
        }

        return res.status(200).json({
            success: true,
            message: `User role updated to ${role} successfully.`,
            data: {
                userId: user.id,
                role: user.role,
            },
        });
    } catch (error) {
        return next(error);
    }
};



export const archiveUser: RequestHandler = async (req, res) => {
    const { userId } = req.params;

    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid user ID.",
        });
    }


    const validation = archiveUserSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid archive reason.",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    const { reason } = validation.data;

    if (!req.authUser) {
        return res.status(401).json({
            success: false,
            message: "Authentication required.",
        });
    }

    if (req.authUser.id === userId) {
        return res.status(403).json({
            success: false,
            message: "You cannot archive your own account.",
        });
    }

    const user = await User.findById(userId);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found.",
        });
    }

    if (user.role === "SUPER_ADMIN") {
        return res.status(403).json({
            success: false,
            message: "SUPER_ADMIN accounts cannot be archived.",
        });
    }

    if (
        req.authUser.role === "ADMIN" &&
        user.role === "ADMIN"
    ) {
        return res.status(403).json({
            success: false,
            message: "Only a SUPER_ADMIN can archive an ADMIN account.",
        });
    }

    if (user.status === "ARCHIVED") {
        return res.status(409).json({
            success: false,
            message: "This account is already archived.",
        });
    }


    const previousStatus = user.status;
    const archivedAt = new Date();

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            user.status = "ARCHIVED";
            user.archivedAt = archivedAt;
            user.archivedBy = new mongoose.Types.ObjectId(
                req.authUser!.id
            );

            await user.save({ session });

            await RefreshSession.updateMany(
                { userId: user._id, revokedAt: null },
                { $set: { revokedAt: new Date() } },
                { session }
            );

            await createAuditLog({
                action: "USER_ARCHIVED",
                performedBy: req.authUser!.id,
                targetType: "USER",
                targetId: userId,
                reason,
                previousValue: {
                    status: previousStatus,
                },
                newValue: {
                    status: "ARCHIVED",
                },
                request: req,
                session,
            });
        });
    } finally {
        await session.endSession();
    }

    return res.status(200).json({
        success: true,
        message: "User account archived successfully.",
        data: {
            userId: user.id,
            status: user.status,
            archivedAt: user.archivedAt,
            reason,
        },
    });
};


export const restoreArchivedUser: RequestHandler = async (req, res) => {
    const { userId } = req.params;

    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid user ID.",
        });
    }

    const validation = restoreUserSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid restoration reason.",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    if (!req.authUser) {
        return res.status(401).json({
            success: false,
            message: "Authentication required.",
        });
    }

    if (req.authUser.id === userId) {
        return res.status(403).json({
            success: false,
            message: "You cannot restore your own account.",
        });
    }

    const user = await User.findById(userId);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found.",
        });
    }

    if (user.role === "SUPER_ADMIN") {
        return res.status(403).json({
            success: false,
            message: "SUPER_ADMIN accounts cannot be restored through this endpoint.",
        });
    }

    if (
        req.authUser.role === "ADMIN" &&
        user.role === "ADMIN"
    ) {
        return res.status(403).json({
            success: false,
            message: "Only a SUPER_ADMIN can restore an ADMIN account.",
        });
    }

    if (user.status !== "ARCHIVED") {
        return res.status(409).json({
            success: false,
            message: "This account is not archived.",
        });
    }

    const { reason } = validation.data;


    const previousStatus = user.status;
    const restoredAt = new Date();

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            user.status = "INACTIVE";
            user.restoredAt = restoredAt;
            user.restoredBy = new mongoose.Types.ObjectId(
                req.authUser!.id
            );
            user.restorationReason = reason;

            await user.save({ session });

            await createAuditLog({
                action: "USER_RESTORED",
                performedBy: req.authUser!.id,
                targetType: "USER",
                targetId: userId,
                reason,
                previousValue: {
                    status: previousStatus,
                },
                newValue: {
                    status: "INACTIVE",
                },
                request: req,
                session,
            });
        });
    } finally {
        await session.endSession();
    }


    return res.status(200).json({
        success: true,
        message: "User account restored successfully. Account remains inactive.",
        data: {
            userId: user.id,
            status: user.status,
            restoredAt: user.restoredAt,
            restoredBy: user.restoredBy,
            restorationReason: user.restorationReason,
        },
    });
};

