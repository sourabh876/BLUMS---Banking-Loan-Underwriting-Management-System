
import mongoose from "mongoose";
import { Queue, QueueEvents, Worker } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";

import {
  createNotificationEmailProcessor,
  handleNotificationJobFailure,
} from "../modules/notifications/notification.worker.js";

import {
  EmailDeliveryError,
} from "../modules/notifications/email.service.js";

import {
  reconcileFailedEmailDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import {
  NotificationEmailDelivery,
} from "../modules/notifications/notification-email-delivery.model.js";

import {
  OutboxEvent,
} from "../modules/notifications/outbox/outbox-event.model.js";

const queueName = `blums-exhaustion-recovery-${randomUUID()}`;
const testJobId = `exhaustion-recovery-${randomUUID()}`;

const testEmail = "exhaustion-recovery@example.test";

const testQueue = new Queue<NotificationEmailJob>(queueName, {
  connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
  connection: createRedisConnection(),
});

const runTest = async (): Promise<void> => {
  let failureWorker: Worker<NotificationEmailJob> | undefined;
  let recoveryWorker: Worker<NotificationEmailJob> | undefined;

  let outboxEventId: mongoose.Types.ObjectId | undefined;

  let initialAttempts = 0;
  let recoveryAttempts = 0;

  try {
    await connectDatabase();

    await Promise.all([
      testQueue.waitUntilReady(),
      queueEvents.waitUntilReady(),
    ]);

    // Create a valid Outbox event for recovery.
    const outboxEvent = await OutboxEvent.create({
      eventKey: `exhaustion-recovery-${randomUUID()}`,
      eventType: "DOCUMENT_NOTIFICATION_EMAIL",
      aggregateType: "DOCUMENT",
      aggregateId: new mongoose.Types.ObjectId(),
      payload: {
        email: testEmail,
        title: "Exhaustion recovery test",
        message: "Testing recovery after retry exhaustion.",
      },
      status: "PROCESSED",
      attempts: 0,
    });

    outboxEventId = outboxEvent._id;

    // Start a worker that fails all three initial attempts.
    failureWorker = new Worker<NotificationEmailJob>(
      queueName,
      createNotificationEmailProcessor(async ({ email }) => {
        initialAttempts++;

        console.log("Initial email attempt:", {
          email,
          attempt: initialAttempts,
        });

        throw new EmailDeliveryError(
          "Simulated temporary SMTP failure",
          "RETRYABLE"
        );
      }),
      {
        connection: createRedisConnection(),
        concurrency: 1,
      }
    );

    await failureWorker.waitUntilReady();

    const originalJob = await testQueue.add(
      "test-exhaustion-recovery",
      {
        email: testEmail,
        title: "Exhaustion recovery test",
        message: "Testing recovery after retry exhaustion.",
        outboxEventId: outboxEventId.toString(),
      },
      {
        jobId: testJobId,
        attempts: 3,
        backoff: {
          type: "fixed",
          delay: 200,
        },
      }
    );

    // Wait until all initial attempts fail.
    try {
      await originalJob.waitUntilFinished(queueEvents, 15000);
      throw new Error("Expected the original job to fail.");
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Expected the original job to fail."
      ) {
        throw error;
      }
    }

    await failureWorker.close();
    failureWorker = undefined;

    const failedJob = await testQueue.getJob(testJobId);

    if (!failedJob || await failedJob.getState() !== "failed") {
      throw new Error("Original BullMQ job did not reach failed state.");
    }

    // Apply the production failure handler.
    await handleNotificationJobFailure(
      failedJob,
      new Error("Simulated temporary SMTP failure")
    );

    // Make the recovery immediately eligible for this test.
    await NotificationEmailDelivery.updateOne(
      {
        jobId: testJobId,
        status: "FAILED",
      },
      {
        $set: {
          nextRecoveryAt: new Date(Date.now() - 1000),
        },
      }
    );

    const failedDelivery = await NotificationEmailDelivery.findOne({
      jobId: testJobId,
    }).lean();

    console.log("Before recovery:", {
      status: failedDelivery?.status,
      attempts: failedDelivery?.attempts,
      recoveryAttempts: failedDelivery?.recoveryAttempts,
    });

    if (failedDelivery?.status !== "FAILED") {
      throw new Error("Expected FAILED before recovery.");
    }

    // Run the actual recovery service.
    const recoveryResult = await reconcileFailedEmailDeliveries(testQueue);

    console.log("Recovery service result:", recoveryResult);

    if (
      recoveryResult.recovered !== 1 ||
      recoveryResult.failed !== 0
    ) {
      throw new Error("Expected exactly one successful recovery enqueue.");
    }

    // Start a new worker that succeeds on the recovered attempt.
    recoveryWorker = new Worker<NotificationEmailJob>(
      queueName,
      createNotificationEmailProcessor(async ({ email }) => {
        recoveryAttempts++;

        console.log("Recovery email attempt:", {
          email,
          attempt: recoveryAttempts,
        });
      }),
      {
        connection: createRedisConnection(),
        concurrency: 1,
      }
    );

    await recoveryWorker.waitUntilReady();

    const recoveredJob = await testQueue.getJob(testJobId);

    if (!recoveredJob) {
      throw new Error("Recovered BullMQ job was not found.");
    }

    await recoveredJob.waitUntilFinished(queueEvents, 15000);

    const finalDelivery = await NotificationEmailDelivery.findOne({
      jobId: testJobId,
    }).lean();

    console.log("Final delivery:", {
      status: finalDelivery?.status,
      attempts: finalDelivery?.attempts,
      recoveryAttempts: finalDelivery?.recoveryAttempts,
      sentAt: finalDelivery?.sentAt,
    });

    if (finalDelivery?.status !== "SENT") {
      throw new Error(
        `Expected SENT, received ${finalDelivery?.status}.`
      );
    }

    if (finalDelivery.attempts !== 4) {
      throw new Error(
        `Expected 4 total delivery attempts, received ${finalDelivery.attempts}.`
      );
    }

    if (finalDelivery.recoveryAttempts !== 1) {
      throw new Error(
        `Expected 1 recovery attempt, received ${finalDelivery.recoveryAttempts}.`
      );
    }

    if (initialAttempts !== 3 || recoveryAttempts !== 1) {
      throw new Error("Unexpected email sender invocation count.");
    }

    console.log(
      "SUCCESS: Email delivery exhausted initial retries, recovered through the Outbox event, and was successfully sent."
    );
  } finally {
    if (failureWorker) {
      await failureWorker.close();
    }

    if (recoveryWorker) {
      await recoveryWorker.close();
    }

    await testQueue.obliterate({ force: true });

    await Promise.all([
      NotificationEmailDelivery.deleteOne({
        jobId: testJobId,
      }),
      ...(outboxEventId
        ? [OutboxEvent.deleteOne({ _id: outboxEventId })]
        : []),
    ]);

    await Promise.all([
      queueEvents.close(),
      testQueue.close(),
    ]);

    await mongoose.disconnect();
  }
};

runTest().catch((error) => {
  console.error("Exhaustion recovery test failed:", error);
  process.exitCode = 1;
});
