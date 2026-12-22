
import mongoose from "mongoose";
import { Queue, QueueEvents, Worker } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";
import {
  createNotificationEmailProcessor,
} from "../modules/notifications/notification.worker.js";

import {
  EmailDeliveryError,
} from "../modules/notifications/email.service.js";

import {
  NotificationEmailDelivery,
} from "../modules/notifications/notification-email-delivery.model.js";

const queueName = `blums-email-outcomes-${randomUUID()}`;

const testQueue = new Queue<NotificationEmailJob>(queueName, {
  connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
  connection: createRedisConnection(),
});

const runTest = async (): Promise<void> => {
  let worker: Worker<NotificationEmailJob> | undefined;

  const jobIds: string[] = [];

  try {
    await connectDatabase();

    await Promise.all([
      testQueue.waitUntilReady(),
      queueEvents.waitUntilReady(),
    ]);

    worker = new Worker<NotificationEmailJob>(
      queueName,
      createNotificationEmailProcessor(async ({ email }) => {
        if (email === "rejected@example.test") {
          throw new EmailDeliveryError(
            "Simulated permanent SMTP rejection",
            "REJECTED"
          );
        }

        if (email === "uncertain@example.test") {
          throw new EmailDeliveryError(
            "Simulated SMTP timeout",
            "UNCERTAIN"
          );
        }

        if (email === "retry@example.test") {
          throw new EmailDeliveryError(
            "Simulated temporary SMTP rejection",
            "RETRYABLE"
          );
        }
      }),
      {
        connection: createRedisConnection(),
        concurrency: 1,
      }
    );

    await worker.waitUntilReady();

    const scenarios = [
      {
        email: "rejected@example.test",
        expectedStatus: "REJECTED",
        shouldSucceed: false,
      },
      {
        email: "uncertain@example.test",
        expectedStatus: "NEEDS_REVIEW",
        shouldSucceed: false,
      },
    ];

    for (const scenario of scenarios) {
      const jobId = `outcome-${randomUUID()}`;
      jobIds.push(jobId);

      const job = await testQueue.add(
        "test-email-outcome",
        {
          email: scenario.email,
          title: "Outcome test",
          message: "Testing email delivery classification.",
          outboxEventId: new mongoose.Types.ObjectId().toString(),
        },
        {
          jobId,
          attempts: 3,
          backoff: { type: "fixed", delay: 100 },
        }
      );

      let failedAsExpected = false;

      try {
        await job.waitUntilFinished(queueEvents, 15000);
      } catch {
        failedAsExpected = true;
      }

      if (!failedAsExpected) {
        throw new Error(`Expected job failure: ${scenario.email}`);
      }

      const delivery = await NotificationEmailDelivery.findOne({
        jobId,
      }).lean();

      console.log("Outcome test:", {
        email: scenario.email,
        status: delivery?.status,
        attempts: delivery?.attempts,
      });

      if (delivery?.status !== scenario.expectedStatus) {
        throw new Error(
          `Expected ${scenario.expectedStatus}, received ${delivery?.status}`
        );
      }

      if (delivery?.attempts !== 1) {
        throw new Error(
          `Expected one processing attempt, received ${delivery?.attempts}`
        );
      }
    }

    console.log(
      "SUCCESS: Permanent rejection and uncertain delivery were classified without automatic retries."
    );
  } finally {
    if (worker) {
      await worker.close();
    }

    await testQueue.obliterate({ force: true });

    if (jobIds.length > 0) {
      await NotificationEmailDelivery.deleteMany({
        jobId: { $in: jobIds },
      });
    }

    await Promise.all([
      queueEvents.close(),
      testQueue.close(),
    ]);

    await mongoose.disconnect();
  }
};

runTest().catch((error) => {
  console.error("Email outcome test failed:", error);
  process.exitCode = 1;
});
