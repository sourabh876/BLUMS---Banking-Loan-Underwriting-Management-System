
import { randomUUID } from "node:crypto";
import { Worker, UnrecoverableError, type Job } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";
import { sendDocumentNotificationEmail, EmailDeliveryError } from "./email.service.js";
import type { NotificationEmailJob } from "./notification.queue.js";
import { NotificationEmailDelivery } from "./notification-email-delivery.model.js";

const DELIVERY_HEARTBEAT_INTERVAL_MS = 60 * 1000;
const EMAIL_RECOVERY_DELAY_MS = 5 * 60 * 1000;
const MAX_RECOVERY_ATTEMPTS = 3;

type EmailSender = (input: {
  email: string;
  title: string;
  message: string;
}) => Promise<void>;

/**
 * Creates an injectable notification email processor.
 *
 * Production uses Nodemailer.
 * Tests can inject a fake sender without sending real emails.
 */
export const createNotificationEmailProcessor = (
  sendEmail: EmailSender
) => {
  return async (job: Job<NotificationEmailJob>): Promise<void> => {
    if (!job.id) {
      throw new Error("Notification email job ID is missing.");
    }

    const { email, title, message, outboxEventId } = job.data;

    const lockToken = randomUUID();
    const now = new Date();

    // Create the delivery record if it does not exist.
    try {
      await NotificationEmailDelivery.updateOne(
        { jobId: job.id },
        {
          $setOnInsert: {
            jobId: job.id,
            outboxEventId,
            recipientEmail: email,
            status: "PENDING",
            attempts: 0,
          },
        },
        { upsert: true }
      );
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== 11000
      ) {
        throw error;
      }
    }

    // Atomically claim an eligible delivery.
    const delivery = await NotificationEmailDelivery.findOneAndUpdate(
      {
        jobId: job.id,
        $or: [
          { status: "PENDING" },
          { status: "RECOVERING" },
        ],
      },
      {
        $set: {
          status: "PROCESSING",
          lockedAt: now,
          lockToken,
          lastError: null,
        },
        $inc: {
          attempts: 1,
        },
      },
      { returnDocument: "after" }
    );

    if (!delivery) {
      const existingDelivery =
        await NotificationEmailDelivery.findOne({
          jobId: job.id,
        }).lean();

      if (existingDelivery?.status === "SENT") {
        console.log(`Email already sent. Skipping job: ${job.id}`);
        return;
      }

      throw new Error(
        `Email delivery is currently locked or unavailable: ${job.id}`
      );
    }

    let lockLost = false;
    let heartbeatPromise: Promise<void> | null = null;

    // Renew the MongoDB delivery lock periodically.
    const heartbeatTimer = setInterval(() => {
      if (heartbeatPromise || lockLost) {
        return;
      }

      heartbeatPromise = (async () => {
        try {
          const result = await NotificationEmailDelivery.updateOne(
            {
              jobId: job.id,
              status: "PROCESSING",
              lockToken,
            },
            {
              $set: {
                lockedAt: new Date(),
              },
            }
          );

          if (result.modifiedCount !== 1) {
            lockLost = true;

            console.error(
              `Delivery lock lost during email processing: ${job.id}`
            );
          }
        } catch (error) {
          lockLost = true;

          console.error(
            `Delivery heartbeat failed for ${job.id}:`,
            error instanceof Error ? error.message : error
          );
        } finally {
          heartbeatPromise = null;
        }
      })();
    }, DELIVERY_HEARTBEAT_INTERVAL_MS);

    // Stop future heartbeats and wait for any active database update.
    const stopHeartbeat = async (): Promise<void> => {
      clearInterval(heartbeatTimer);

      if (heartbeatPromise) {
        await heartbeatPromise;
      }
    };

    try {
      if (lockLost) {
        throw new Error(`Delivery lock lost before sending: ${job.id}`);
      }

      // Injected sender: SMTP in production, fake sender in tests.
      try {
        await sendEmail({ email, title, message });

        await stopHeartbeat();
      } catch (error) {
        await stopHeartbeat();

        // If the lock was lost, the email outcome cannot be trusted.
        if (lockLost) {
          throw new UnrecoverableError(
            `Email delivery outcome is uncertain because the lock was lost: ${job.id}`
          );
        }

        const errorMessage =
          error instanceof Error
            ? error.message
            : "Unknown email delivery error.";

        // Classify errors from the email service.
        const outcome =
          error instanceof EmailDeliveryError
            ? error.outcome
            : "UNCERTAIN";

        if (outcome === "UNCERTAIN") {
          const updateResult = await NotificationEmailDelivery.updateOne(
            {
              jobId: job.id,
              status: "PROCESSING",
              lockToken,
            },
            {
              $set: {
                status: "NEEDS_REVIEW",
                lockedAt: null,
                lockToken: null,
                nextRecoveryAt: null,
                lastError: errorMessage.slice(0, 2000),
              },
            }
          );

          if (updateResult.modifiedCount !== 1) {
            throw new Error(
              `Could not persist uncertain email outcome: ${job.id}`
            );
          }

          throw new UnrecoverableError(
            `Email delivery outcome is uncertain. Manual review required: ${job.id}`
          );
        }

        if (outcome === "REJECTED") {
          const updateResult = await NotificationEmailDelivery.updateOne(
            {
              jobId: job.id,
              status: "PROCESSING",
              lockToken,
            },
            {
              $set: {
                status: "REJECTED",
                lockedAt: null,
                lockToken: null,
                nextRecoveryAt: null,
                lastError: errorMessage.slice(0, 2000),
              },
            }
          );

          if (updateResult.modifiedCount !== 1) {
            throw new Error(
              `Could not persist rejected email outcome: ${job.id}`
            );
          }

          throw new UnrecoverableError(
            `SMTP permanently rejected the email: ${job.id}`
          );
        }

        // RETRYABLE: release the lock so BullMQ can retry.
        const retryUpdate = await NotificationEmailDelivery.updateOne(
          {
            jobId: job.id,
            status: "PROCESSING",
            lockToken,
          },
          {
            $set: {
              status: "PENDING",
              lockedAt: null,
              lockToken: null,
              lastError: errorMessage.slice(0, 2000),
            },
          }
        );

        if (retryUpdate.modifiedCount !== 1) {
          throw new Error(
            `Could not release delivery lock for retry: ${job.id}`
          );
        }

        throw error;

      }

      // SMTP may already have accepted the email.
      // Never reset an uncertain delivery to PENDING.

      // SMTP may already have accepted the email.
      // Never retry automatically when the delivery lock is lost.
      if (lockLost) {
        const lockLossMessage =
          `Email may have been sent, but delivery lock was lost: ${job.id}`;

        try {
          const reviewResult =
            await NotificationEmailDelivery.updateOne(
              {
                jobId: job.id,
                status: "PROCESSING",
                lockToken,
              },
              {
                $set: {
                  status: "NEEDS_REVIEW",
                  lockedAt: null,
                  lockToken: null,
                  nextRecoveryAt: null,
                  lastError: lockLossMessage,
                },
              }
            );

          if (reviewResult.modifiedCount !== 1) {
            console.error(
              `Could not immediately mark uncertain delivery for review: ${job.id}`
            );
          }
        } catch (error) {
          console.error(
            `Failed to persist uncertain delivery after lock loss: ${job.id}`,
            error instanceof Error ? error.message : error
          );
        }

        throw new UnrecoverableError(lockLossMessage);
      }


      const result = await NotificationEmailDelivery.updateOne(
        {
          jobId: job.id,
          status: "PROCESSING",
          lockToken,
        },
        {
          $set: {
            status: "SENT",
            sentAt: new Date(),
            lockedAt: null,
            lockToken: null,
            lastError: null,
          },
        }
      );

      if (result.modifiedCount !== 1) {
        throw new Error(
          `Email was sent, but delivery status could not be confirmed: ${job.id}`
        );
      }

      console.log(`Notification email sent successfully: ${job.id}`);
    } finally {
      await stopHeartbeat();
    }
  };
};

// Production worker uses the real Nodemailer email service.
export const notificationWorker = new Worker<NotificationEmailJob>(
  "notification-email",
  createNotificationEmailProcessor(sendDocumentNotificationEmail),
  {
    connection: createRedisConnection(),
    concurrency: 5,
  }
);


export const handleNotificationJobFailure = async (
  job: Job<NotificationEmailJob> | undefined,
  error: Error
): Promise<void> => {
  console.error(
    `Notification job failed: ${job?.id ?? "unknown"}`,
    error.message
  );

  if (!job?.id) {
    return;
  }

  const maxAttempts = Number(job.opts.attempts ?? 1);
  const attemptsExhausted = job.attemptsMade >= maxAttempts;

  if (!attemptsExhausted) {
    console.log(
      `Email retry pending: ${job.id}. ` +
      `Attempt ${job.attemptsMade}/${maxAttempts}`
    );
    return;
  }

  try {
    const delivery = await NotificationEmailDelivery.findOne({
      jobId: job.id,
    })
      .select("recoveryAttempts")
      .lean();

    if (!delivery) {
      console.warn(`Delivery record not found: ${job.id}`);
      return;
    }

    const recoveryExhausted =
      delivery.recoveryAttempts >= MAX_RECOVERY_ATTEMPTS;

    const nextRecoveryAt = new Date(
      Date.now() + EMAIL_RECOVERY_DELAY_MS
    );

    const result = await NotificationEmailDelivery.updateOne(
      {
        jobId: job.id,
        status: "PENDING",
      },
      {
        $set: {
          status: recoveryExhausted ? "EXHAUSTED" : "FAILED",
          nextRecoveryAt: recoveryExhausted ? null : nextRecoveryAt,
          lastError: error.message.slice(0, 2000),
          lockedAt: null,
          lockToken: null,
        },
      }
    );

    if (result.modifiedCount === 1) {
      console.error(
        recoveryExhausted
          ? `Email delivery permanently exhausted: ${job.id}`
          : `Email recovery scheduled for ${nextRecoveryAt.toISOString()}: ${job.id}`
      );
    }
  } catch (updateError) {
    console.error(
      `Failed to update exhausted email delivery ${job.id}:`,
      updateError
    );
  }
};


notificationWorker.on("completed", (job) => {
  console.log(`Notification job completed: ${job.id}`);
});

notificationWorker.on("failed", (job, error) => {
  void handleNotificationJobFailure(job, error);
});

notificationWorker.on("error", (error) => {
  console.error("Notification worker error:", error.message);
});


