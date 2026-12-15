
import { Queue } from "bullmq";
import { createRedisConnection } from "../../config/redis.js";

// Data required to send an email notification.

export interface NotificationEmailJob {
  email: string;
  title: string;
  message: string;
  outboxEventId: string;
}


// Dedicated Redis connection for the notification queue.
const redisConnection = createRedisConnection();

// Create the notification email queue.
export const notificationQueue = new Queue<NotificationEmailJob>(
  "notification-email",
  {
    connection: redisConnection,

    defaultJobOptions: {
      // Retry failed jobs up to 3 times.
      attempts: 3,

      // Wait progressively longer between retries.
      backoff: {
        type: "exponential",
        delay: 5000,
      },

      // Keep a limited history of completed jobs.
      removeOnComplete: {
        age: 24 * 60 * 60,
        count: 1000,
      },

      // Retain failed jobs for investigation.
      removeOnFail: {
        age: 7 * 24 * 60 * 60,
      },
    },
  }
);
