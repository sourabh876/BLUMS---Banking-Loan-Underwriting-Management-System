
import type { ClientSession } from "mongoose";
import type { Request } from "express";

import type {
  AuditAction,
  AuditTargetType,
} from "@blums/shared";

import { AuditLog } from "./audit-log.model.js";

interface CreateAuditLogInput {
  action: AuditAction;
  performedBy: string;

  targetType: AuditTargetType;
  targetId: string;

  reason?: string;

  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;

  request?: Request;
  session?: ClientSession;
}

export const createAuditLog = async (
  input: CreateAuditLogInput
): Promise<void> => {
  const auditData = {
    action: input.action,
    performedBy: input.performedBy,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason ?? null,
    previousValue: input.previousValue ?? null,
    newValue: input.newValue ?? null,
    ipAddress: input.request?.ip ?? null,
    userAgent: input.request?.get("user-agent") ?? null,
  };

  if (input.session) {
    await AuditLog.create([auditData], {
      session: input.session,
    });

    return;
  }

  await AuditLog.create(auditData);
};
