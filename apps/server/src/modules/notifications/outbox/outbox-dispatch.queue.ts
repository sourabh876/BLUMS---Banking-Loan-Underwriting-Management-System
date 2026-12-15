
import { Queue } from "bullmq";
import { createRedisConnection } from "../../../config/redis.js";

export const outboxDispatchQueue = new Queue(
  "notification-outbox-dispatch",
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
