import { Worker } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";

import {
    reconcileFailedEmailDeliveries,
    reconcileStaleRecoveringDeliveries,
    reconcileStaleProcessingDeliveries,
    reconcileOrphanedPendingDeliveries,
} from "./notification-email-reconciliation.service.js";

export const notificationEmailRecoveryWorker = new Worker(
    "notification-email-recovery",
    async (job) => {
        if (job.name !== "reconcile-email-deliveries") {
            throw new Error(`Unknown email recovery job: ${job.name}`);
        }

        console.log("Starting email delivery reconciliation...");

        const processingResult =
            await reconcileStaleProcessingDeliveries();

        const staleResult =
            await reconcileStaleRecoveringDeliveries();

        const pendingResult = await reconcileOrphanedPendingDeliveries();

        const recoveryResult =
            await reconcileFailedEmailDeliveries();

        console.log("Email delivery reconciliation completed:", {
            staleProcessingDeliveries: processingResult,
            staleDeliveries: staleResult,
            failedDeliveries: recoveryResult,
            orphanedPendingDeliveries: pendingResult,
        });

        return {
            processingResult,
            staleResult,
            pendingResult,
            recoveryResult,
        };
    },
    {
        connection: createRedisConnection(),
        concurrency: 1,
    }
);

notificationEmailRecoveryWorker.on("failed", (job, error) => {
    console.error(
        `Email recovery job failed: ${job?.id ?? "unknown"}`,
        error.message
    );
});

notificationEmailRecoveryWorker.on("error", (error) => {
    console.error("Email recovery worker error:", error.message);
});