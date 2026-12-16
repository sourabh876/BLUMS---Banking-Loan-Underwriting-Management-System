
import { randomUUID } from "node:crypto";

import { OutboxEvent } from "./outbox-event.model.js";
import { notificationQueue } from "../notification.queue.js";

// Maximum events processed in one dispatcher execution.
const BATCH_SIZE = 10;

// A dispatcher owns an event for up to 2 minutes.
const LOCK_TIMEOUT_MS = 2 * 60 * 1000;

// Retry publishing with exponential backoff.
const BASE_RETRY_DELAY_MS = 5000;
const MAX_RETRY_DELAY_MS = 15 * 60 * 1000;

const getRetryDelay = (attempts: number): number => {
  const delay =
    BASE_RETRY_DELAY_MS * Math.pow(2, Math.max(0, attempts - 1));

  return Math.min(delay, MAX_RETRY_DELAY_MS);
};

// Atomically claim one pending or abandoned event.
const claimOutboxEvent = async () => {
  const now = new Date();
  const staleLockDate = new Date(
    now.getTime() - LOCK_TIMEOUT_MS
  );

  const lockToken = randomUUID();

  return OutboxEvent.findOneAndUpdate(
    {
      $or: [
        {
          status: "PENDING",
          availableAt: { $lte: now },
        },
        {
          status: "PROCESSING",
          lockedAt: { $lte: staleLockDate },
        },
      ],
    },
    {
      $set: {
        status: "PROCESSING",
        lockedAt: now,
        lockToken,
      },
      $inc: {
        attempts: 1,
      },
    },
    {
      returnDocument: "after",
      sort: {
        availableAt: 1,
        createdAt: 1,
      },
    }
  );
};

// Publish one event to the existing BullMQ email queue.
const publishOutboxEvent = async (
  event: NonNullable<Awaited<ReturnType<typeof claimOutboxEvent>>>
): Promise<void> => {

  if (!event.payload) {
    throw new Error(`Missing payload for outbox event: ${event._id.toString()}`);
  }

  if (event.eventType !== "DOCUMENT_NOTIFICATION_EMAIL") {
    throw new Error(`Unsupported outbox event: ${event.eventType}`);
  }

  // The outbox MongoDB ID provides a stable BullMQ job ID.
  // Avoid colons in custom BullMQ job IDs.
  await notificationQueue.add(
    "send-document-notification",
    {
      email: event.payload.email,
      title: event.payload.title,
      message: event.payload.message,
      outboxEventId: event._id.toString(),
    },
    {
      jobId: `outbox-${event._id.toString()}`,
    }
  );
};

// Process pending outbox events.
export const dispatchPendingOutboxEvents = async (): Promise<{
  published: number;
  failed: number;
}> => {
  let published = 0;
  let failed = 0;

  for (let index = 0; index < BATCH_SIZE; index += 1) {
    const event = await claimOutboxEvent();

    if (!event) {
      break;
    }

    try {
      // Publish the email job to Redis.
      await publishOutboxEvent(event);

      // Mark the event processed only if we still own its lock.
      const result = await OutboxEvent.updateOne(
        {
          _id: event._id,
          status: "PROCESSING",
          lockToken: event.lockToken,
        },
        {
          $set: {
            status: "PROCESSED",
            processedAt: new Date(),
            lockedAt: null,
            lockToken: null,
            lastError: null,
          },
        }
      );

      if (result.modifiedCount === 1) {
        published += 1;
      } else {
        console.warn(
          `Outbox event ${event._id} was published, but its lock was lost before completion.`
        );
      }
    } catch (error) {
      failed += 1;

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unknown outbox publishing error.";

      const retryDelay = getRetryDelay(event.attempts);

      // Return the event to PENDING for a later retry.
      await OutboxEvent.updateOne(
        {
          _id: event._id,
          status: "PROCESSING",
          lockToken: event.lockToken,
        },
        {
          $set: {
            status: "PENDING",
            availableAt: new Date(Date.now() + retryDelay),
            lockedAt: null,
            lockToken: null,
            lastError: errorMessage.slice(0, 2000),
          },
        }
      );

      console.error(
        `Failed to publish outbox event ${event._id}. Retry scheduled.`,
        errorMessage
      );
    }
  }

  return {
    published,
    failed,
  };
};
