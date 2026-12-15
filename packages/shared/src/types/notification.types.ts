
export const NOTIFICATION_TYPES = [
  "DOCUMENT_UPLOADED",
  "DOCUMENT_VERIFIED",
  "DOCUMENT_REJECTED",
  "DOCUMENT_REPLACEMENT_UPLOADED",
] as const;

export type NotificationType =
  (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TARGET_TYPES = [
  "LOAN_APPLICATION",
  "DOCUMENT",
] as const;

export type NotificationTargetType =
  (typeof NOTIFICATION_TARGET_TYPES)[number];

export interface NotificationSummary {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  targetType: NotificationTargetType;
  targetId: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}
