
import mongoose from "mongoose";

import type {
  NotificationType,
  NotificationTargetType,
} from "@blums/shared";

import { User } from "../users/user.model.js";
import { createOutboxEvent } from "./outbox/outbox.service.js";

import { Notification } from "./notification.model.js";

interface CreateNotificationInput {
  recipientId: string;
  title: string;
  message: string;
  type: NotificationType;
  targetType: NotificationTargetType;
  targetId: string;
}

export const createNotification = async (
  input: CreateNotificationInput
) => {
  const [notification] = await Notification.create([
    {
      recipientId: new mongoose.Types.ObjectId(
        input.recipientId
      ),
      title: input.title,
      message: input.message,
      type: input.type,
      targetType: input.targetType,
      targetId: new mongoose.Types.ObjectId(
        input.targetId
      ),
    },
  ]);

  return notification;
};

export const listUserNotifications = async (
  recipientId: string,
  page: number,
  limit: number,
  unreadOnly = false
) => {
  const filters: Record<string, unknown> = {
    recipientId,
  };

  if (unreadOnly) {
    filters.isRead = false;
  }

  const skip = (page - 1) * limit;

  const [notifications, total] = await Promise.all([
    Notification.find(filters)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Notification.countDocuments(filters),
  ]);

  return {
    notifications,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getUnreadNotificationCount = async (
  recipientId: string
) => {
  return Notification.countDocuments({
    recipientId,
    isRead: false,
  });
};

export const markNotificationAsRead = async (
  notificationId: string,
  recipientId: string
) => {
  const notification = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      recipientId,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  );

  if (notification) {
    return notification;
  }

  // Distinguish an already-read notification from a missing
  // notification without exposing another user's notification.
  const existingNotification = await Notification.exists({
    _id: notificationId,
    recipientId,
  });

  if (!existingNotification) {
    return null;
  }

  return Notification.findOne({
    _id: notificationId,
    recipientId,
  });
};



interface NotifyDocumentEventInput {
  recipientId: string;
  title: string;
  message: string;
  type: NotificationType;
  targetId: string;
}

export const notifyDocumentEvent = async (
  input: NotifyDocumentEventInput
): Promise<void> => {
  // Retrieve recipient email before starting the transaction.
  const recipient = await User.findById(input.recipientId)
    .select("email")
    .lean();

  if (!recipient?.email) {
    throw new Error("Notification recipient email not found.");
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // 1. Create the in-app notification.
      const [notification] = await Notification.create(
        [
          {
            recipientId: new mongoose.Types.ObjectId(
              input.recipientId
            ),
            title: input.title,
            message: input.message,
            type: input.type,
            targetType: "DOCUMENT",
            targetId: new mongoose.Types.ObjectId(
              input.targetId
            ),
          },
        ],
        { session }
      );

      if (!notification) {
        throw new Error("Failed to create in-app notification.");
      }

      // 2. Create the email event in the Outbox.
      await createOutboxEvent(
        {
          eventType: "DOCUMENT_NOTIFICATION_EMAIL",

          eventKey: [
            input.type,
            input.targetId,
            input.recipientId,
          ].join(":"),

          aggregateId: input.targetId,

          payload: {
            email: recipient.email,
            title: input.title,
            message: input.message,
          },
        },
        session
      );
    });

    console.log(
      `Notification and outbox event created for ${recipient.email}`
    );
  } finally {
    await session.endSession();
  }
};



export const markAllNotificationsAsRead = async (
  recipientId: string
) => {
  const result = await Notification.updateMany(
    {
      recipientId,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return {
    modifiedCount: result.modifiedCount,
  };
};

const NOTIFICATION_RETENTION_DAYS = 90;

export const cleanupOldNotifications = async () => {
  const retentionDate = new Date();

  retentionDate.setDate(
    retentionDate.getDate() - NOTIFICATION_RETENTION_DAYS
  );

  const result = await Notification.deleteMany({
    isRead: true,
    createdAt: { $lt: retentionDate },
  });

  return {
    deletedCount: result.deletedCount,
    retentionDays: NOTIFICATION_RETENTION_DAYS,
  };
};