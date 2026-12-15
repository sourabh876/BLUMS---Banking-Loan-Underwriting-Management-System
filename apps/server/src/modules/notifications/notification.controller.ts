import type { RequestHandler } from "express";

import {
    listNotificationsSchema,
    notificationParamsSchema,
} from "./notification.validation.js";

import {
    listUserNotifications,
    getUnreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
} from "./notification.service.js";

export const listNotifications: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const query = listNotificationsSchema.parse(req.query);

        const result = await listUserNotifications(
            req.authUser.id,
            query.page,
            query.limit,
            query.unreadOnly
        );

        res.status(200).json({
            success: true,
            message: "Notifications retrieved successfully.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const getUnreadCount: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const count = await getUnreadNotificationCount(
            req.authUser.id
        );

        res.status(200).json({
            success: true,
            message: "Unread notification count retrieved successfully.",
            data: { unreadCount: count },
        });
    } catch (error) {
        next(error);
    }
};

export const markAsRead: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const { notificationId } = notificationParamsSchema.parse(
            req.params
        );

        const notification = await markNotificationAsRead(
            notificationId,
            req.authUser.id
        );

        if (!notification) {
            res.status(404).json({
                success: false,
                message: "Notification not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Notification marked as read.",
            data: notification,
        });
    } catch (error) {
        next(error);
    }
};

export const markAllAsRead: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const result = await markAllNotificationsAsRead(
            req.authUser.id
        );

        res.status(200).json({
            success: true,
            message: "All notifications marked as read.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};