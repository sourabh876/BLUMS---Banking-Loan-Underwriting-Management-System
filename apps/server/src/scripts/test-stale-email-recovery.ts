
import mongoose from "mongoose";
import { Queue, QueueEvents, Worker } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";

import {
    reconcileStaleRecoveringDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";

const queueName = "blums-stale-email-test";

const testQueue = new Queue<NotificationEmailJob>(queueName, {
    connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
    connection: createRedisConnection(),
});

const prefix = `stale-test-${randomUUID()}`;

const jobIds = {
    missing: `${prefix}-missing`,
    exhausted: `${prefix}-exhausted`,
    delayed: `${prefix}-delayed`,
    completed: `${prefix}-completed`,
};

const fakeJobData: NotificationEmailJob = {
    email: "fake-stale@example.test",
    title: "Stale recovery test",
    message: "Simulated test notification.",
    outboxEventId: new mongoose.Types.ObjectId().toString(),
};

const createStaleDelivery = async (
    jobId: string,
    recoveryAttempts: number
): Promise<void> => {
    await NotificationEmailDelivery.create({
        jobId,
        outboxEventId: new mongoose.Types.ObjectId(),
        recipientEmail: fakeJobData.email,
        status: "RECOVERING",
        attempts: 3,
        recoveryAttempts,
        lockedAt: new Date(Date.now() - 6 * 60 * 1000),
        lockToken: randomUUID(),
        lastError: null,
    });
};

const runStaleRecoveryTest = async (): Promise<void> => {
    let testWorker: Worker<NotificationEmailJob> | undefined;

    try {
        await connectDatabase();

        await Promise.all([
            testQueue.waitUntilReady(),
            queueEvents.waitUntilReady(),
        ]);

        // 1. Create a completed BullMQ job.
        testWorker = new Worker<NotificationEmailJob>(
            queueName,
            async () => {
                console.log("Processing test job for completed state.");
            },
            {
                connection: createRedisConnection(),
                concurrency: 1,
            }
        );

        await testWorker.waitUntilReady();

        const completedJob = await testQueue.add(
            "completed-test",
            fakeJobData,
            {
                jobId: jobIds.completed,
                removeOnComplete: false,
            }
        );

        await completedJob.waitUntilFinished(queueEvents, 30000);

        await testWorker.close();
        testWorker = undefined;

        // 2. Create a delayed BullMQ job.
        await testQueue.add(
            "delayed-test",
            fakeJobData,
            {
                jobId: jobIds.delayed,
                delay: 60 * 1000,
            }
        );

        // 3. Create four stale MongoDB delivery records.
        await createStaleDelivery(jobIds.missing, 0);
        await createStaleDelivery(jobIds.exhausted, 3);
        await createStaleDelivery(jobIds.delayed, 1);
        await createStaleDelivery(jobIds.completed, 1);

        // 4. Run stale delivery reconciliation.
        const result = await reconcileStaleRecoveringDeliveries(
            testQueue
        );

        console.log("Stale reconciliation result:", result);

        // 5. Verify individual statuses.
        const deliveries = await NotificationEmailDelivery.find({
            jobId: { $in: Object.values(jobIds) },
        }).lean();

        const statusMap = Object.fromEntries(
            deliveries.map((delivery) => [
                delivery.jobId,
                delivery.status,
            ])
        );

        console.log("Final statuses:", statusMap);

        if (statusMap[jobIds.missing] !== "FAILED") {
            throw new Error("Missing job should return to FAILED.");
        }

        if (statusMap[jobIds.exhausted] !== "EXHAUSTED") {
            throw new Error("Exhausted delivery should become EXHAUSTED.");
        }

        if (statusMap[jobIds.delayed] !== "RECOVERING") {
            throw new Error("Delayed job should remain RECOVERING.");
        }

        if (statusMap[jobIds.completed] !== "NEEDS_REVIEW") {
            throw new Error(
                "Completed job with uncertain delivery should become NEEDS_REVIEW."
            );
        }

        if (
            result.released !== 1 ||
            result.waiting !== 1 ||
            result.uncertain !== 1
        ) {
            throw new Error("Unexpected stale reconciliation counters.");
        }

        console.log(
            "SUCCESS: Stale email recovery scenarios passed."
        );
    } finally {
        if (testWorker) {
            await testWorker.close();
        }

        await testQueue.obliterate({ force: true });

        await NotificationEmailDelivery.deleteMany({
            jobId: { $in: Object.values(jobIds) },
        });

        await Promise.all([
            queueEvents.close(),
            testQueue.close(),
        ]);

        await mongoose.disconnect();
    }
};

runStaleRecoveryTest().catch((error) => {
    console.error("Stale email recovery test failed:", error);
    process.exitCode = 1;
});
