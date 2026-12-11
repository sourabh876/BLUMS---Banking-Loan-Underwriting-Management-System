
import { Queue, QueueEvents, Worker } from "bullmq";
import { createRedisConnection } from "../config/redis.js";

interface RetryTestJob {
  message: string;
}

const queueName = "blums-retry-test";

// Create an isolated queue for testing.
const testQueue = new Queue<RetryTestJob>(queueName, {
  connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
  connection: createRedisConnection(),
});

// Worker deliberately fails every job.
const testWorker = new Worker<RetryTestJob>(
  queueName,
  async (job) => {
    console.log(`Processing attempt ${job.attemptsMade + 1}`);

    throw new Error("Intentional failure for retry testing.");
  },
  {
    connection: createRedisConnection(),
    concurrency: 1,
  }
);

testWorker.on("failed", (job, error) => {
  console.log(
    `Attempt ${job?.attemptsMade ?? "unknown"} failed: ${error.message}`
  );
});

testWorker.on("error", (error) => {
  console.error("Test worker error:", error.message);
});

const testRetries = async (): Promise<void> => {
  try {
    await Promise.all([
      testQueue.waitUntilReady(),
      queueEvents.waitUntilReady(),
      testWorker.waitUntilReady(),
    ]);

    const job = await testQueue.add(
      "retry-demo",
      {
        message: "Testing BullMQ retry mechanism",
      },
      {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: true,
        removeOnFail: false,
      }
    );

    console.log("Retry test job added:", job.id);

    try {
      await job.waitUntilFinished(queueEvents);
    } catch (error) {
      const failedJob = job.id
        ? await testQueue.getJob(job.id)
        : null;

      console.log("Retry test finished.");
      console.log("Final status:", await failedJob?.getState());
      console.log("Total attempts:", failedJob?.attemptsMade);
      console.log(
        "Final error:",
        error instanceof Error ? error.message : error
      );
    }
  } finally {
    await Promise.all([
      testWorker.close(),
      queueEvents.close(),
      testQueue.close(),
    ]);

    console.log("Retry test connections closed.");
  }
};

testRetries().catch((error) => {
  console.error("Retry test failed:", error);
  process.exitCode = 1;
});
