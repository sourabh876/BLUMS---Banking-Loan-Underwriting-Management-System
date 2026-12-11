
import { Worker } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";
import { sendDocumentNotificationEmail } from "./email.service.js";
import type { NotificationEmailJob } from "./notification.queue.js";

// Create a dedicated Redis connection for the worker.
const redisConnection = createRedisConnection();

// Process notification email jobs.
export const notificationWorker = new Worker<NotificationEmailJob>(
  "notification-email",
  async (job) => {
    console.log(`Processing notification job: ${job.id}`);

    await sendDocumentNotificationEmail({
      email: job.data.email,
      title: job.data.title,
      message: job.data.message,
    });

    console.log(`Notification email sent successfully: ${job.id}`);
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

// Listen for successfully completed jobs.
notificationWorker.on("completed", (job) => {
  console.log(`Notification job completed: ${job.id}`);
});

// Listen for failed jobs.
notificationWorker.on("failed", (job, error) => {
  console.error(
    `Notification job failed: ${job?.id ?? "unknown"}`,
    error.message
  );
});

// Listen for worker-level errors.
notificationWorker.on("error", (error) => {
  console.error("Notification worker error:", error.message);
});
