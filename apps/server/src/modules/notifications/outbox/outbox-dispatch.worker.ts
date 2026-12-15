
import { Worker } from "bullmq";

import { createRedisConnection } from "../../../config/redis.js";
import { dispatchPendingOutboxEvents } from "./outbox.dispatcher.js";

export const outboxDispatchWorker = new Worker(
  "notification-outbox-dispatch",

  async (job) => {
    console.log(`Running outbox dispatcher job: ${job.id}`);

    const result = await dispatchPendingOutboxEvents();

    console.log(
      `Outbox dispatch completed. Published: ${result.published}, Failed: ${result.failed}`
    );

    return result;
  },

  {
    connection: createRedisConnection(),
    concurrency: 1,
  }
);

outboxDispatchWorker.on("completed", (job) => {
  console.log(`Outbox dispatch job completed: ${job.id}`);
});

outboxDispatchWorker.on("failed", (job, error) => {
  console.error(
    `Outbox dispatch job failed: ${job?.id ?? "unknown"}`,
    error.message
  );
});

outboxDispatchWorker.on("error", (error) => {
  console.error("Outbox dispatch worker error:", error.message);
});
