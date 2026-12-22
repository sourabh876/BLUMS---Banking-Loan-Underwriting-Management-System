import { randomUUID } from "node:crypto";
import type { Queue } from "bullmq";

import { notificationQueue } from "./notification.queue.js";
import type { NotificationEmailJob } from "./notification.queue.js";
import { NotificationEmailDelivery } from "./notification-email-delivery.model.js";
import { OutboxEvent } from "./outbox/outbox-event.model.js";

const MAX_RECOVERY_ATTEMPTS = 3;
const RECOVERY_DELAY_MS = 5 * 60 * 1000;
const BATCH_SIZE = 10;

export const reconcileFailedEmailDeliveries = async (queue: Queue<NotificationEmailJob> = notificationQueue): Promise<{
    recovered: number;
    skipped: number;
    failed: number;
}> => {
    let recovered = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < BATCH_SIZE; i++) {
        const now = new Date();
        const lockToken = randomUUID();

        const delivery =
            await NotificationEmailDelivery.findOneAndUpdate(
                {
                    status: "FAILED",
                    recoveryAttempts: { $lt: MAX_RECOVERY_ATTEMPTS },
                    nextRecoveryAt: { $lte: now },
                    
                },
                {
                    $set: {
                        status: "RECOVERING",
                        lockedAt: now,
                        lockToken,
                        lastRecoveryAt: now,
                    },
                    $inc: {
                        recoveryAttempts: 1,
                    },
                },
                {
                    returnDocument: "after",
                    sort: { nextRecoveryAt: 1, createdAt: 1 },
                }
            );

        if (!delivery) {
            break;
        }

        // Tracks whether BullMQ has accepted the replacement job.
        let jobEnqueued = false;

        try {
            const jobId = delivery.jobId;

            const outboxEvent = await OutboxEvent.findById(
                delivery.outboxEventId
            ).lean();

            if (!outboxEvent || !outboxEvent.payload) {
                throw new Error(
                    `Outbox event not found: ${delivery.outboxEventId}`
                );
            }

            if (outboxEvent.eventType !== "DOCUMENT_NOTIFICATION_EMAIL") {
                throw new Error(
                    `Unsupported Outbox event type: ${outboxEvent.eventType}`
                );
            }

            const existingJob = await queue.getJob(jobId);

            if (existingJob) {
                const state = await existingJob.getState();

                if (state === "failed") {
                    await existingJob.remove();
                } else {
                    // Do not create a duplicate job.
                    // Keep RECOVERING so the existing job can be handled
                    // by the worker or investigated if its state is ambiguous.
                    skipped++;

                    console.log(
                        `Recovery skipped; existing job found: ${jobId}, state: ${state}`
                    );

                    continue;
                }
            }

            await queue.add(
                "send-document-notification",
                {
                    email: outboxEvent.payload.email,
                    title: outboxEvent.payload.title,
                    message: outboxEvent.payload.message,
                    outboxEventId: outboxEvent._id.toString(),
                },
                {
                    jobId,
                }
            );

            // From this point onward, the job exists in BullMQ.
            jobEnqueued = true;

            // Release the recovery lock.
            // The worker may already have claimed the delivery.
            const updateResult = await NotificationEmailDelivery.updateOne(
                {
                    _id: delivery._id,
                    status: "RECOVERING",
                    lockToken,
                },
                {
                    $set: {
                        status: "PENDING",
                        lockedAt: null,
                        lockToken: null,
                        nextRecoveryAt: null,
                        lastError: null,
                    },
                }
            );
            
            if (updateResult.modifiedCount !== 1) {
                throw new Error(
                    `Could not persist email delivery outcome: ${jobId}`
                );
            }

            console.log(`Email delivery requeued: ${jobId}`);

            recovered++;
        } catch (error) {
            const errorMessage =
                error instanceof Error
                    ? error.message
                    : "Unknown email recovery error.";

            // Never revert to FAILED if BullMQ already accepted the job.
            // The worker must be allowed to process the queued job.
            if (jobEnqueued) {
                console.error(
                    `Job was queued, but delivery state update needs attention: ${delivery.jobId}`,
                    errorMessage
                );

                continue;
            }

            try {
                const recoveryExhausted =
                    delivery.recoveryAttempts >= MAX_RECOVERY_ATTEMPTS;

                await NotificationEmailDelivery.updateOne(
                    {
                        _id: delivery._id,
                        status: "RECOVERING",
                        lockToken,
                    },
                    {
                        $set: {
                            status: recoveryExhausted ? "EXHAUSTED" : "FAILED",
                            lockedAt: null,
                            lockToken: null,
                            nextRecoveryAt: recoveryExhausted
                                ? null
                                : new Date(Date.now() + RECOVERY_DELAY_MS),
                            lastError: errorMessage.slice(0, 2000),
                        },
                    }
                );
            } catch (updateError) {
                console.error(
                    `Could not update failed recovery record: ${delivery.jobId}`,
                    updateError
                );
            }

            failed++;

            console.error(
                `Email delivery recovery failed: ${delivery.jobId}`,
                errorMessage
            );
        }
    }

    return { recovered, skipped, failed };
};


const PENDING_DELIVERY_TIMEOUT_MS = 5 * 60 * 1000;

export const reconcileOrphanedPendingDeliveries = async (
    queue: Queue<NotificationEmailJob> = notificationQueue
): Promise<{
    failedRecovered: number;
    uncertain: number;
    skipped: number;
}> => {
    let failedRecovered = 0;
    let uncertain = 0;
    let skipped = 0;

    const staleBefore = new Date(
        Date.now() - PENDING_DELIVERY_TIMEOUT_MS
    );

    const deliveries = await NotificationEmailDelivery.find({
        status: "PENDING",
        updatedAt: { $lte: staleBefore },
    })
        .sort({ updatedAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

    for (const delivery of deliveries) {
        try {
            const job = await queue.getJob(delivery.jobId);
            const state = job ? await job.getState() : "missing";

            if (
                state === "waiting" ||
                state === "delayed" ||
                state === "active"
            ) {
                skipped++;
                continue;
            }

            if (state === "failed" && job) {
                const maxAttempts = Number(job.opts.attempts ?? 1);
                const attemptsExhausted =
                    job.attemptsMade >= maxAttempts;

                if (!attemptsExhausted) {
                    skipped++;
                    continue;
                }

                const result = await NotificationEmailDelivery.updateOne(
                    {
                        _id: delivery._id,
                        status: "PENDING",
                        updatedAt: delivery.updatedAt,
                    },
                    {
                        $set: {
                            status: "FAILED",
                            nextRecoveryAt: new Date(
                                Date.now() + RECOVERY_DELAY_MS
                            ),
                            lockedAt: null,
                            lockToken: null,
                            lastError:
                                "BullMQ retries were exhausted before the delivery failure was recorded.",
                        },
                    }
                );

                if (result.modifiedCount === 1) {
                    failedRecovered++;
                }

                continue;
            }

            if (state === "completed" || state === "missing") {
                const result = await NotificationEmailDelivery.updateOne(
                    {
                        _id: delivery._id,
                        status: "PENDING",
                        updatedAt: delivery.updatedAt,
                    },
                    {
                        $set: {
                            status: "NEEDS_REVIEW",
                            nextRecoveryAt: null,
                            lockedAt: null,
                            lockToken: null,
                            lastError:
                                `Pending delivery has no safely recoverable BullMQ job. Job state: ${state}. Manual investigation required.`,
                        },
                    }
                );

                if (result.modifiedCount === 1) {
                    uncertain++;
                }

                continue;
            }

            skipped++;
        } catch (error) {
            console.error(
                `Could not reconcile orphaned pending delivery: ${delivery.jobId}`,
                error
            );
        }
    }

    return { failedRecovered, uncertain, skipped };
};



const RECOVERY_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

export const reconcileStaleRecoveringDeliveries = async (queue: Queue<NotificationEmailJob> = notificationQueue): Promise<{
    released: number;
    waiting: number;
    uncertain: number;
}> => {
    let released = 0;
    let waiting = 0;
    let uncertain = 0;

    const staleBefore = new Date(
        Date.now() - RECOVERY_LOCK_TIMEOUT_MS
    );

    const staleDeliveries = await NotificationEmailDelivery.find({
        status: "RECOVERING",
        lockedAt: { $lte: staleBefore },
    })
        .sort({ lockedAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

    for (const delivery of staleDeliveries) {
        try {
            const job = await queue.getJob(delivery.jobId);

            const state = job ? await job.getState() : "missing";

            if (state === "waiting" || state === "delayed" || state === "active") {
                // A BullMQ job still exists. Let the worker or BullMQ
                // stalled-job mechanism handle it.
                waiting++;
                continue;
            }

            if (state === "completed") {
                // BullMQ completed the job, but MongoDB does not confirm SENT.
                // Never automatically resend an email with an uncertain outcome.

                const result = await NotificationEmailDelivery.updateOne(
                    {
                        _id: delivery._id,
                        status: "RECOVERING",
                        lockToken: delivery.lockToken,
                        lockedAt: delivery.lockedAt,
                    },
                    {
                        $set: {
                            status: "NEEDS_REVIEW",
                            lockedAt: null,
                            lockToken: null,
                            nextRecoveryAt: null,
                            lastError:
                                "BullMQ job completed, but email delivery status is not confirmed. Manual investigation required.",
                        },
                    }
                );

                if (result.modifiedCount === 1) {
                    uncertain++;

                    console.warn(
                        `Email delivery requires manual review: ${delivery.jobId}`
                    );
                }

                continue;
            }

            if (state === "failed" || state === "missing") {
                const recoveryExhausted =
                    delivery.recoveryAttempts >= MAX_RECOVERY_ATTEMPTS;

                const result = await NotificationEmailDelivery.updateOne(
                    {
                        _id: delivery._id,
                        status: "RECOVERING",
                        lockToken: delivery.lockToken,
                        lockedAt: delivery.lockedAt,
                    },
                    {
                        $set: {
                            status: recoveryExhausted ? "EXHAUSTED" : "FAILED",
                            lockedAt: null,
                            lockToken: null,
                            nextRecoveryAt: recoveryExhausted
                                ? null
                                : new Date(Date.now() + RECOVERY_DELAY_MS),
                            lastError:
                                `Stale recovery lock released. BullMQ job state: ${state}`,
                        },
                    }
                );

                if (result.modifiedCount === 1) {
                    if (recoveryExhausted) {
                        console.error(
                            `Email recovery attempts exhausted: ${delivery.jobId}`
                        );
                    } else {
                        released++;

                        console.log(
                            `Stale recovery lock released: ${delivery.jobId}`
                        );
                    }
                }
            }
        } catch (error) {
            console.error(
                `Could not inspect stale delivery: ${delivery.jobId}`,
                error
            );
        }
    }

    return { released, waiting, uncertain };
};

const PROCESSING_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

export const reconcileStaleProcessingDeliveries = async (): Promise<{
    reviewed: number;
}> => {
    let reviewed = 0;

    const staleBefore = new Date(
        Date.now() - PROCESSING_LOCK_TIMEOUT_MS
    );

    const staleDeliveries = await NotificationEmailDelivery.find({
        status: "PROCESSING",
        lockedAt: { $lte: staleBefore },
    })
        .sort({ lockedAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

    for (const delivery of staleDeliveries) {
        try {
            const result = await NotificationEmailDelivery.updateOne(
                {
                    _id: delivery._id,
                    status: "PROCESSING",
                    lockToken: delivery.lockToken,
                    lockedAt: delivery.lockedAt,
                },
                {
                    $set: {
                        status: "NEEDS_REVIEW",
                        lockedAt: null,
                        lockToken: null,
                        nextRecoveryAt: null,
                        lastError:
                            "Email processing lock expired. The SMTP delivery outcome is uncertain. Manual investigation required.",
                    },
                }
            );

            if (result.modifiedCount === 1) {
                reviewed++;

                console.warn(
                    `Stale email delivery requires manual review: ${delivery.jobId}`
                );
            }
        } catch (error) {
            console.error(
                `Could not reconcile stale processing delivery: ${delivery.jobId}`,
                error
            );
        }
    }

    return { reviewed };
};