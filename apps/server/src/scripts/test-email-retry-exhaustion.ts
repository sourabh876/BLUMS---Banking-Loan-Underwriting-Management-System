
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
  NotificationEmailDelivery,
} from "../modules/notifications/notification-email-delivery.model.js";

const queueName = `blums-email-exhaustion-${randomUUID()}`;
const testJobId = `exhaustion-${randomUUID()}`;

const testQueue = new Queue<NotificationEmailJob>(queueName, {
  connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
  connection: createRedisConnection(),
});

const runTest = async (): Promise<void> => {
  let worker: Worker<NotificationEmailJob> | undefined;
  let sendAttempts = 0;

  try {
    await connectDatabase();

    await Promise.all([
      testQueue.waitUntilReady(),
      queueEvents.waitUntilReady(),
    ]);

    worker = new Worker<NotificationEmailJob>(
      queueName,
      createNotificationEmailProcessor(async ({ email }) => {
        sendAttempts++;

        console.log("Simulated email attempt:", {
          email,
          attempt: sendAttempts,
        });

        // Every attempt fails with a temporary SMTP error.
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

    await worker.waitUntilReady();

    const job = await testQueue.add(
      "test-email-exhaustion",
      {
        email: "exhaustion@example.test",
        title: "Retry exhaustion test",
        message: "Testing all retry attempts.",
        outboxEventId: new mongoose.Types.ObjectId().toString(),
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

    // The job should fail after exhausting all three attempts.
    let jobFailedAsExpected = false;

    try {
      await job.waitUntilFinished(queueEvents, 15000);
    } catch {
      jobFailedAsExpected = true;
    }

    if (!jobFailedAsExpected) {
      throw new Error("Expected BullMQ job to fail after three attempts.");
    }

    // Retrieve the completed failed job state.
    const failedJob = await testQueue.getJob(testJobId);

    if (!failedJob) {
      throw new Error("Failed BullMQ job could not be found.");
    }

    console.log("BullMQ exhaustion:", {
      state: await failedJob.getState(),
      attemptsMade: failedJob.attemptsMade,
      sendAttempts,
    });

    if (failedJob.attemptsMade !== 3 || sendAttempts !== 3) {
      throw new Error("Expected exactly three email delivery attempts.");
    }

    // Execute the same failure handler used by the production worker.
    await handleNotificationJobFailure(
      failedJob,
      new Error("Simulated temporary SMTP failure")
    );

    const delivery = await NotificationEmailDelivery.findOne({
      jobId: testJobId,
    }).lean();

    console.log("Final delivery:", {
      status: delivery?.status,
      attempts: delivery?.attempts,
      recoveryAttempts: delivery?.recoveryAttempts,
      nextRecoveryAt: delivery?.nextRecoveryAt,
      lastError: delivery?.lastError,
    });

    if (delivery?.status !== "FAILED") {
      throw new Error(
        `Expected FAILED status, received ${delivery?.status}.`
      );
    }

    if (delivery.attempts !== 3) {
      throw new Error(
        `Expected 3 delivery attempts, received ${delivery.attempts}.`
      );
    }

    if (delivery.recoveryAttempts !== 0) {
      throw new Error("Expected zero recovery attempts.");
    }

    if (
      !delivery.nextRecoveryAt ||
      delivery.nextRecoveryAt.getTime() <= Date.now()
    ) {
      throw new Error("Expected a future nextRecoveryAt timestamp.");
    }

    console.log(
      "SUCCESS: Three retryable failures exhausted BullMQ attempts. Delivery marked FAILED and scheduled for recovery."
    );
  } finally {
    if (worker) {
      await worker.close();
    }

    await testQueue.obliterate({ force: true });

    await NotificationEmailDelivery.deleteOne({
      jobId: testJobId,
    });

    await Promise.all([
      queueEvents.close(),
      testQueue.close(),
    ]);

    await mongoose.disconnect();
  }
};

runTest().catch((error) => {
  console.error("Retry exhaustion test failed:", error);
  process.exitCode = 1;
});
