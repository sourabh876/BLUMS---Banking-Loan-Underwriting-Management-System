import { Queue } from "bullmq";
import { createRedisConnection } from "../../config/redis.js";

export const notificationEmailRecoveryQueue = new Queue(
  "notification-email-recovery",
  {
    connection: createRedisConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
      removeOnComplete: true,
      removeOnFail: {
        age: 7 * 24 * 60 * 60,
      },
    },
  }
);

export const scheduleEmailRecovery = async (): Promise<void> => {
  await notificationEmailRecoveryQueue.upsertJobScheduler(
    "reconcile-email-deliveries",
    {
      every: 60 * 1000,
    },
    {
      name: "reconcile-email-deliveries",
      data: {},
    }
  );

  console.log("Email recovery scheduler registered (every 60 seconds).");
};