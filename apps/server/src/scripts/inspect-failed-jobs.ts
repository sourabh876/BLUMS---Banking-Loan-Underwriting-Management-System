
import { Queue } from "bullmq";
import { createRedisConnection } from "../config/redis.js";

const queue = new Queue("blums-retry-test", {
  connection: createRedisConnection(),
});

const inspectFailedJobs = async (): Promise<void> => {
  try {
    const failedJobs = await queue.getFailed(0, 19);

    console.log("Failed jobs found:", failedJobs.length);

    for (const job of failedJobs) {
      console.log({
        id: job.id,
        name: job.name,
        attemptsMade: job.attemptsMade,
        state: await job.getState(),
        failedReason: job.failedReason,
      });
    }
  } finally {
    await queue.close();
  }
};

inspectFailedJobs().catch((error) => {
  console.error("Failed job inspection error:", error);
  process.exitCode = 1;
});

