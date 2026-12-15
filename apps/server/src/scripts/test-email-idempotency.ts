
import mongoose from "mongoose";
import { QueueEvents } from "bullmq";

import { connectDatabase } from "../config/database.js";
import { createRedisConnection } from "../config/redis.js";

import { notificationQueue } from "../modules/notifications/notification.queue.js";
import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";
import { OutboxEvent } from "../modules/notifications/outbox/outbox-event.model.js";

const testEmailIdempotency = async (): Promise<void> => {
    const queueEvents = new QueueEvents("notification-email", {
        connection: createRedisConnection(),
    });

    try {
        await connectDatabase();
        await notificationQueue.waitUntilReady();
        await queueEvents.waitUntilReady();

        // Find an email that was already successfully delivered.
        const delivery = await NotificationEmailDelivery.findOne({
            status: "SENT",
        }).sort({ createdAt: -1 });

        if (!delivery) {
            throw new Error(
                "No SENT delivery record found. Run the Outbox email test first."
            );
        }

        const outboxEvent = await OutboxEvent.findById(
            delivery.outboxEventId
        );

        if (!outboxEvent || !outboxEvent.payload) {
            throw new Error("Corresponding Outbox event or payload not found.");
        }

        const jobId = delivery.jobId;

        // Check whether the original BullMQ job still exists.
        const existingJob = await notificationQueue.getJob(jobId);

        if (existingJob) {
            const state = await existingJob.getState();

            if (state === "active") {
                throw new Error(
                    "The original email job is still active. Try again later."
                );
            }

            await existingJob.remove();
        }

        const attemptsBefore = delivery.attempts;

        console.log("Existing delivery:", jobId);
        console.log("Delivery status:", delivery.status);
        console.log("Attempts before duplicate:", attemptsBefore);

        // Recreate the same job using the same deterministic ID.
        const duplicateJob = await notificationQueue.add(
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

        // Wait for the worker to process the duplicate.
        const result = await duplicateJob.waitUntilFinished(
            queueEvents,
            30000
        );

        const updatedDelivery =
            await NotificationEmailDelivery.findOne({
                jobId,
            });

        console.log("Duplicate job result:", result);
        console.log("Delivery status after duplicate:", updatedDelivery?.status);
        console.log("Attempts after duplicate:", updatedDelivery?.attempts);

        if (
            updatedDelivery?.status !== "SENT" ||
            updatedDelivery.attempts !== attemptsBefore
        ) {
            throw new Error(
                "Idempotency verification failed."
            );
        }

        console.log(
            "SUCCESS: Previously sent email was not sent again."
        );
    } catch (error) {
        console.error("Idempotency test failed:", error);
        process.exitCode = 1;
    } finally {
        await queueEvents.close();
        await notificationQueue.close();
        await mongoose.disconnect();
    }
};

testEmailIdempotency();
