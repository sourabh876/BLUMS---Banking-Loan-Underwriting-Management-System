
import { Worker } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";
import { cleanupOldNotifications } from "./notification.service.js";

export const notificationCleanupWorker = new Worker(
  "notification-cleanup",
  async (job) => {
    console.log(`Starting notification cleanup job: ${job.id}`);

    const result = await cleanupOldNotifications();

    console.log(
      `Notification cleanup completed. Deleted: ${result.deletedCount}, Retention: ${result.retentionDays} days.`
    );

    return result;
  },
  {
    connection: createRedisConnection(),
    concurrency: 1,
  }
);

notificationCleanupWorker.on("completed", (job) => {
  console.log(`Cleanup job completed: ${job.id}`);
});

notificationCleanupWorker.on("failed", (job, error) => {
  console.error(
    `Cleanup job failed: ${job?.id ?? "unknown"}`,
    error.message
  );
});

notificationCleanupWorker.on("error", (error) => {
  console.error("Notification cleanup worker error:", error.message);
});
