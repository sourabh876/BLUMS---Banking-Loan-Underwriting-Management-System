
import mongoose from "mongoose";
import { Queue, QueueEvents, Worker } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";
import { createNotificationEmailProcessor } from "../modules/notifications/notification.worker.js";

import {
    reconcileFailedEmailDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";
import { OutboxEvent } from "../modules/notifications/outbox/outbox-event.model.js";

const queueName = "blums-email-recovery-test";

const testQueue = new Queue<NotificationEmailJob>(queueName, {
    connection: createRedisConnection(),
});

const queueEvents = new QueueEvents(queueName, {
    connection: createRedisConnection(),
});

const testJobId = `recovery-test-${randomUUID()}`;

const testEmail = "fake-recovery@example.test";

const runEmailRecoveryTest = async (): Promise<void> => {
    let testWorker: Worker<NotificationEmailJob> | undefined;
    let outboxEventId: mongoose.Types.ObjectId | undefined;

    try {
        await connectDatabase();

        await Promise.all([
            testQueue.waitUntilReady(),
            queueEvents.waitUntilReady(),
        ]);

        // Create an isolated Outbox event.
        const outboxEvent = await OutboxEvent.create({
            eventKey: `recovery-test-${randomUUID()}`,
            eventType: "DOCUMENT_NOTIFICATION_EMAIL",
            aggregateType: "DOCUMENT",
            aggregateId: new mongoose.Types.ObjectId(),
            payload: {
                email: testEmail,
                title: "Recovery test",
                message: "This is a simulated notification email.",
            },
            status: "PROCESSED",
            attempts: 0,
        });

        outboxEventId = outboxEvent._id;

        // Create a delivery that is eligible for recovery.
        await NotificationEmailDelivery.create({
            jobId: testJobId,
            outboxEventId,
            recipientEmail: testEmail,
            status: "FAILED",
            attempts: 3,
            recoveryAttempts: 0,
            nextRecoveryAt: new Date(Date.now() - 1000),
            lastError: "Simulated original delivery failure.",
        });

        // Trigger recovery using the isolated queue.
        const recoveryResult = await reconcileFailedEmailDeliveries(
            testQueue
        );

        console.log("Recovery result:", recoveryResult);

        if (recoveryResult.recovered !== 1) {
            throw new Error("Expected exactly one recovered delivery.");
        }

        // Start a worker with a fake sender.
        testWorker = new Worker<NotificationEmailJob>(
            queueName,
            createNotificationEmailProcessor(async ({ email, title }) => {
                console.log("Fake email sender invoked:", {
                    email,
                    title,
                });
            }),
            {
                connection: createRedisConnection(),
                concurrency: 1,
            }
        );

        await testWorker.waitUntilReady();

        // Wait for the requeued job to finish.
        const job = await testQueue.getJob(testJobId);

        if (!job) {
            throw new Error("Recovered BullMQ job was not found.");
        }

        await job.waitUntilFinished(queueEvents, 30000);

        // Verify the final MongoDB delivery status.
        const delivery = await NotificationEmailDelivery.findOne({
            jobId: testJobId,
        }).lean();

        console.log("Final delivery:", {
            status: delivery?.status,
            attempts: delivery?.attempts,
            recoveryAttempts: delivery?.recoveryAttempts,
            sentAt: delivery?.sentAt,
        });

        if (delivery?.status !== "SENT") {
            throw new Error(
                `Expected SENT status, received: ${delivery?.status}`
            );
        }

        console.log(
            "SUCCESS: Failed email delivery was recovered and marked SENT."
        );
    } finally {
        if (testWorker) {
            await testWorker.close();
        }

        await testQueue.obliterate({ force: true });

        await Promise.all([
            NotificationEmailDelivery.deleteOne({
                jobId: testJobId,
            }),
            ...(outboxEventId
                ? [OutboxEvent.deleteOne({ _id: outboxEventId })]
                : []),
        ]);

        await Promise.all([
            queueEvents.close(),
            testQueue.close(),
        ]);

        await mongoose.disconnect();
    }
};

runEmailRecoveryTest().catch((error) => {
    console.error("Email recovery test failed:", error);
    process.exitCode = 1;
});
