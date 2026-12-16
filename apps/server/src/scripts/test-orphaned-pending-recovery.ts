
import mongoose from "mongoose";
import type { Queue } from "bullmq";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";

import type { NotificationEmailJob } from "../modules/notifications/notification.queue.js";

import {
    reconcileOrphanedPendingDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import {
    NotificationEmailDelivery,
} from "../modules/notifications/notification-email-delivery.model.js";

const testPrefix = `orphaned-pending-${randomUUID()}`;

const createdIds: mongoose.Types.ObjectId[] = [];

const jobStates = new Map<string, {
    state: string;
    attemptsMade?: number;
    attempts?: number;
}>();

const mockQueue = {
    getJob: async (jobId: string) => {
        const job = jobStates.get(jobId);

        if (!job) return undefined;

        return {
            getState: async () => job.state,
            attemptsMade: job.attemptsMade ?? 0,
            opts: {
                attempts: job.attempts ?? 1,
            },
        };
    },
} as unknown as Queue<NotificationEmailJob>;

const createStaleDelivery = async (jobId: string) => {
    const delivery = await NotificationEmailDelivery.create({
        jobId,
        outboxEventId: new mongoose.Types.ObjectId(),
        recipientEmail: "orphaned-pending@example.test",
        status: "PENDING",
        attempts: 1,
        recoveryAttempts: 0,
    });

    await NotificationEmailDelivery.updateOne(
        { _id: delivery._id },
        {
            $set: {
                updatedAt: new Date(Date.now() - 10 * 60 * 1000),
            },
        },
        { timestamps: false }
    );

    createdIds.push(delivery._id);

    return delivery;
};

const runTest = async (): Promise<void> => {
    try {
        await connectDatabase();

        const waitingId = `${testPrefix}-waiting`;
        const failedId = `${testPrefix}-failed`;
        const completedId = `${testPrefix}-completed`;
        const missingId = `${testPrefix}-missing`;

        // Create four stale PENDING delivery records.
        await Promise.all([
            createStaleDelivery(waitingId),
            createStaleDelivery(failedId),
            createStaleDelivery(completedId),
            createStaleDelivery(missingId),
        ]);

        // Simulate the corresponding BullMQ states.
        jobStates.set(waitingId, {
            state: "waiting",
        });

        jobStates.set(failedId, {
            state: "failed",
            attemptsMade: 3,
            attempts: 3,
        });

        jobStates.set(completedId, {
            state: "completed",
        });

        // missingId deliberately has no BullMQ job.

        const result = await reconcileOrphanedPendingDeliveries(
            mockQueue
        );

        const records = await NotificationEmailDelivery.find({
            _id: { $in: createdIds },
        }).lean();

        const statuses = new Map(
            records.map((record) => [
                record.jobId,
                record.status,
            ])
        );

        console.log("Reconciliation result:", result);

        console.log("Final delivery states:", {
            waiting: statuses.get(waitingId),
            failed: statuses.get(failedId),
            completed: statuses.get(completedId),
            missing: statuses.get(missingId),
        });

        if (statuses.get(waitingId) !== "PENDING") {
            throw new Error("Waiting job should remain PENDING.");
        }

        if (statuses.get(failedId) !== "FAILED") {
            throw new Error("Exhausted failed job should become FAILED.");
        }

        if (statuses.get(completedId) !== "NEEDS_REVIEW") {
            throw new Error("Completed job should become NEEDS_REVIEW.");
        }

        if (statuses.get(missingId) !== "NEEDS_REVIEW") {
            throw new Error("Missing job should become NEEDS_REVIEW.");
        }

        if (
            result.failedRecovered !== 1 ||
            result.uncertain !== 2 ||
            result.skipped !== 1
        ) {
            throw new Error("Unexpected reconciliation counters.");
        }

        console.log(
            "SUCCESS: All four orphaned PENDING recovery scenarios passed."
        );
    } finally {
        await NotificationEmailDelivery.deleteMany({
            _id: { $in: createdIds },
        });

        await mongoose.disconnect();
    }
};

runTest().catch((error) => {
    console.error("Orphaned pending recovery test failed:", error);
    process.exitCode = 1;
});
