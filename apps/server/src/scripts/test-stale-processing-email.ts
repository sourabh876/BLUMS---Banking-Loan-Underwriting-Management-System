import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { connectDatabase } from "../config/database.js";

import {
    reconcileStaleProcessingDeliveries,
} from "../modules/notifications/notification-email-reconciliation.service.js";

import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";

const prefix = `stale-processing-test-${randomUUID()}`;

const jobIds = {
    stale: `${prefix}-stale`,
    active: `${prefix}-active`,
    pending: `${prefix}-pending`,
};

const activeLockToken = randomUUID();

const runTest = async (): Promise<void> => {
    try {
        await connectDatabase();

        // 1. Create an expired PROCESSING delivery.
        await NotificationEmailDelivery.create({
            jobId: jobIds.stale,
            outboxEventId: new mongoose.Types.ObjectId(),
            recipientEmail: "stale@example.test",
            status: "PROCESSING",
            attempts: 2,
            recoveryAttempts: 0,
            lockedAt: new Date(Date.now() - 6 * 60 * 1000),
            lockToken: randomUUID(),
        });

        // 2. Create a recently renewed PROCESSING delivery.
        await NotificationEmailDelivery.create({
            jobId: jobIds.active,
            outboxEventId: new mongoose.Types.ObjectId(),
            recipientEmail: "active@example.test",
            status: "PROCESSING",
            attempts: 1,
            recoveryAttempts: 0,
            lockedAt: new Date(),
            lockToken: activeLockToken,
        });

        // 3. Create a normal PENDING delivery.
        await NotificationEmailDelivery.create({
            jobId: jobIds.pending,
            outboxEventId: new mongoose.Types.ObjectId(),
            recipientEmail: "pending@example.test",
            status: "PENDING",
            attempts: 0,
            recoveryAttempts: 0,
            lockedAt: null,
            lockToken: null,
        });

        // 4. Run stale PROCESSING reconciliation.
        const result = await reconcileStaleProcessingDeliveries();

        console.log("Stale processing reconciliation:", result);

        // 5. Fetch all three records.
        const deliveries = await NotificationEmailDelivery.find({
            jobId: { $in: Object.values(jobIds) },
        }).lean();

        const deliveryMap = new Map(
            deliveries.map((delivery) => [
                delivery.jobId,
                delivery,
            ])
        );

        const staleDelivery = deliveryMap.get(jobIds.stale);
        const activeDelivery = deliveryMap.get(jobIds.active);
        const pendingDelivery = deliveryMap.get(jobIds.pending);

        console.log("Final statuses:", {
            stale: staleDelivery?.status,
            active: activeDelivery?.status,
            pending: pendingDelivery?.status,
        });

        // 6. Verify expired PROCESSING delivery.
        if (staleDelivery?.status !== "NEEDS_REVIEW") {
            throw new Error(
                "Expired PROCESSING delivery should become NEEDS_REVIEW."
            );
        }

        if (
            staleDelivery.lockedAt !== null ||
            staleDelivery.lockToken !== null ||
            staleDelivery.nextRecoveryAt !== null
        ) {
            throw new Error(
                "Stale delivery lock fields should be cleared."
            );
        }

        if (!staleDelivery.lastError?.includes("outcome is uncertain")) {
            throw new Error(
                "Stale delivery should contain the manual-review explanation."
            );
        }

        // 7. Verify recently renewed PROCESSING delivery.
        if (activeDelivery?.status !== "PROCESSING") {
            throw new Error(
                "Recently renewed PROCESSING delivery must remain PROCESSING."
            );
        }

        if (activeDelivery.lockToken !== activeLockToken) {
            throw new Error(
                "Active delivery lock token must remain unchanged."
            );
        }

        // 8. Verify normal PENDING delivery.
        if (pendingDelivery?.status !== "PENDING") {
            throw new Error(
                "PENDING delivery must remain unchanged."
            );
        }

        if (result.reviewed !== 1) {
            throw new Error(
                "Exactly one stale PROCESSING delivery should be reviewed."
            );
        }

        console.log(
            "SUCCESS: Stale PROCESSING email reconciliation scenarios passed."
        );
    } finally {
        await NotificationEmailDelivery.deleteMany({
            jobId: { $in: Object.values(jobIds) },
        });

        await mongoose.disconnect();
    }
};

runTest().catch((error) => {
    console.error("Stale processing email test failed:", error);
    process.exitCode = 1;
});