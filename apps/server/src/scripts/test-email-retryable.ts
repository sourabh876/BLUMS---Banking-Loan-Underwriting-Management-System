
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

const queueName = `blums-email-retryable-${randomUUID()}`;
const testJobId = `retryable-${randomUUID()}`;

const testQueue = new Queue<NotificationEmailJob>(queueName, {
    connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
    connection: createRedisConnection(),
});

const runTest = async (): Promise<void> => {
    let worker: Worker<NotificationEmailJob> | undefined;
    let sendAttempts = 0;

    try {
        await connectDatabase();

        await Promise.all([
            testQueue.waitUntilReady(),
            queueEvents.waitUntilReady(),
        ]);

        worker = new Worker<NotificationEmailJob>(
            queueName,
            createNotificationEmailProcessor(async ({ email }) => {
                sendAttempts++;

                console.log("Fake email attempt:", {
                    email,
                    attempt: sendAttempts,
                });

                // Simulate a temporary SMTP failure on the first attempt.
                if (sendAttempts === 1) {
                    throw new EmailDeliveryError(
                        "Simulated temporary SMTP failure",
                        "RETRYABLE"
                    );
                }

                // Second attempt succeeds.
            }),
            {
                connection: createRedisConnection(),
                concurrency: 1,
            }
        );

        await worker.waitUntilReady();

        const job = await testQueue.add(
            "test-retryable-email",
            {
                email: "retryable@example.test",
                title: "Retryable delivery test",
                message: "Testing automatic retry behavior.",
                outboxEventId: new mongoose.Types.ObjectId().toString(),
            },
            {
                jobId: testJobId,
                attempts: 3,
                backoff: {
                    type: "fixed",
                    delay: 200,
                },
            }
        );

        // Wait for the retry to complete successfully.
        await job.waitUntilFinished(queueEvents, 15000);

        const delivery = await NotificationEmailDelivery.findOne({
            jobId: testJobId,
        }).lean();

        console.log("Final retry test result:", {
            status: delivery?.status,
            attempts: delivery?.attempts,
            sendAttempts,
            sentAt: delivery?.sentAt,
        });

        if (delivery?.status !== "SENT") {
            throw new Error(
                `Expected SENT, received ${delivery?.status}.`
            );
        }

        if (delivery?.attempts !== 2) {
            throw new Error(
                `Expected 2 delivery attempts, received ${delivery?.attempts}.`
            );
        }

        if (sendAttempts !== 2) {
            throw new Error(
                `Expected sender to run twice, received ${sendAttempts}.`
            );
        }

        console.log(
            "SUCCESS: Retryable email failure was retried and eventually marked SENT."
        );
    } finally {
        if (worker) {
            await worker.close();
        }

        await testQueue.obliterate({ force: true });

        await NotificationEmailDelivery.deleteOne({
            jobId: testJobId,
        });

        await Promise.all([
            queueEvents.close(),
            testQueue.close(),
        ]);

        await mongoose.disconnect();
    }
};

runTest().catch((error) => {
    console.error("Retryable email test failed:", error);
    process.exitCode = 1;
});
