
import mongoose from "mongoose";
import { Queue } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";

import {
    reconcileFailedEmailDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import {
    NotificationEmailDelivery,
} from "../modules/notifications/notification-email-delivery.model.js";

import {
    OutboxEvent,
} from "../modules/notifications/outbox/outbox-event.model.js";

const queueName = `blums-recovery-isolation-${randomUUID()}`;

const testQueue = new Queue<NotificationEmailJob>(queueName, {
    connection: createRedisConnection(),
});

const runTest = async (): Promise<void> => {
    const testRecords: {
        jobId: string;
        outboxEventId: mongoose.Types.ObjectId;
        expectedStatus: string;
    }[] = [];

    try {
        await connectDatabase();
        await testQueue.waitUntilReady();

        const scenarios = [
            {
                email: "failed@example.test",
                status: "FAILED",
                expectedStatus: "PENDING",
            },
            {
                email: "rejected@example.test",
                status: "REJECTED",
                expectedStatus: "REJECTED",
            },
            {
                email: "review@example.test",
                status: "NEEDS_REVIEW",
                expectedStatus: "NEEDS_REVIEW",
            },
        ] as const;

        for (const scenario of scenarios) {
            const jobId = `isolation-${randomUUID()}`;

            const outboxEvent = await OutboxEvent.create({
                eventKey: `isolation-${randomUUID()}`,
                eventType: "DOCUMENT_NOTIFICATION_EMAIL",
                aggregateType: "DOCUMENT",
                aggregateId: new mongoose.Types.ObjectId(),
                payload: {
                    email: scenario.email,
                    title: "Recovery isolation test",
                    message: "Testing recovery eligibility.",
                },
                status: "PROCESSED",
                attempts: 0,
            });

            await NotificationEmailDelivery.create({
                jobId,
                outboxEventId: outboxEvent._id,
                recipientEmail: scenario.email,
                status: scenario.status,
                attempts: 3,
                recoveryAttempts: 0,
                nextRecoveryAt:
                    scenario.status === "FAILED"
                        ? new Date(Date.now() - 1000)
                        : null,
                lastError: `Simulated ${scenario.status} outcome.`,
            });

            testRecords.push({
                jobId,
                outboxEventId: outboxEvent._id,
                expectedStatus: scenario.expectedStatus,
            });
        }

        // Trigger recovery.
        const result = await reconcileFailedEmailDeliveries(testQueue);

        console.log("Recovery result:", result);

        if (result.recovered !== 1) {
            throw new Error(
                `Expected 1 recovered delivery, received ${result.recovered}.`
            );
        }

        // Verify all three delivery states.
        for (const record of testRecords) {
            const delivery = await NotificationEmailDelivery.findOne({
                jobId: record.jobId,
            }).lean();

            console.log("Delivery verification:", {
                jobId: record.jobId,
                actualStatus: delivery?.status,
                expectedStatus: record.expectedStatus,
            });

            if (delivery?.status !== record.expectedStatus) {
                throw new Error(
                    `Expected ${record.expectedStatus}, received ${delivery?.status}.`
                );
            }

            const queuedJob = await testQueue.getJob(record.jobId);

            if (record.expectedStatus === "PENDING" && !queuedJob) {
                throw new Error("FAILED delivery was not requeued.");
            }

            if (
                record.expectedStatus !== "PENDING" &&
                queuedJob
            ) {
                throw new Error(
                    `${record.expectedStatus} delivery was incorrectly requeued.`
                );
            }
        }

        console.log(
            "SUCCESS: Only FAILED deliveries were recovered. REJECTED and NEEDS_REVIEW remained untouched."
        );
    } finally {
        await testQueue.obliterate({ force: true });

        await Promise.all([
            NotificationEmailDelivery.deleteMany({
                jobId: { $in: testRecords.map((record) => record.jobId) },
            }),
            OutboxEvent.deleteMany({
                _id: {
                    $in: testRecords.map((record) => record.outboxEventId),
                },
            }),
        ]);

        await testQueue.close();
        await mongoose.disconnect();
    }
};

runTest().catch((error) => {
    console.error("Recovery isolation test failed:", error);
    process.exitCode = 1;
});

