import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";

import {
    listNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
} from "./notification.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listNotifications);

router.get("/unread-count", getUnreadCount);

router.patch("/read-all", markAllAsRead);

router.patch("/:notificationId/read", markAsRead);

export default router;