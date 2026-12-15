
import mongoose from "mongoose";
import { Queue } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";

import {
    reconcileFailedEmailDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";

const queueName = "blums-email-exhaustion-test";

const testQueue = new Queue<NotificationEmailJob>(queueName, {
    connection: createRedisConnection(),
});

const testJobId = `exhaustion-test-${randomUUID()}`;

const runExhaustionTest = async (): Promise<void> => {
    try {
        await connectDatabase();
        await testQueue.waitUntilReady();

        // Use an Outbox ID that deliberately does not exist.
        const missingOutboxEventId = new mongoose.Types.ObjectId();

        await NotificationEmailDelivery.create({
            jobId: testJobId,
            outboxEventId: missingOutboxEventId,
            recipientEmail: "fake-exhaustion@example.test",
            status: "FAILED",
            attempts: 3,
            recoveryAttempts: 0,
            nextRecoveryAt: new Date(Date.now() - 1000),
            lastError: "Initial simulated delivery failure.",
        });

        for (let attempt = 1; attempt <= 3; attempt++) {
            // Make the delivery eligible immediately.
            await NotificationEmailDelivery.updateOne(
                { jobId: testJobId, status: "FAILED" },
                {
                    $set: {
                        nextRecoveryAt: new Date(Date.now() - 1000),
                    },
                }
            );

            const result = await reconcileFailedEmailDeliveries(testQueue);

            const delivery = await NotificationEmailDelivery.findOne({
                jobId: testJobId,
            }).lean();

            console.log(`Recovery round ${attempt}:`, {
                result,
                status: delivery?.status,
                recoveryAttempts: delivery?.recoveryAttempts,
                nextRecoveryAt: delivery?.nextRecoveryAt,
            });

            if (delivery?.recoveryAttempts !== attempt) {
                throw new Error(
                    `Expected ${attempt} recovery attempts, received ${delivery?.recoveryAttempts}`
                );
            }

            if (attempt < 3 && delivery?.status !== "FAILED") {
                throw new Error(
                    `Expected FAILED after recovery round ${attempt}, received ${delivery?.status}`
                );
            }

            if (attempt === 3 && delivery?.status !== "EXHAUSTED") {
                throw new Error(
                    `Expected EXHAUSTED after third attempt, received ${delivery?.status}`
                );
            }
        }

        console.log(
            "SUCCESS: Email recovery correctly reached EXHAUSTED after three attempts."
        );
    } finally {
        await testQueue.obliterate({ force: true });

        await NotificationEmailDelivery.deleteOne({
            jobId: testJobId,
        });

        await testQueue.close();
        await mongoose.disconnect();
    }
};

runExhaustionTest().catch((error) => {
    console.error("Email exhaustion test failed:", error);
    process.exitCode = 1;
});

