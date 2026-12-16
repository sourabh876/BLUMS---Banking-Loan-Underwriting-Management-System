
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import mongoose from "mongoose";

import { notificationQueue } from "./modules/notifications/notification.queue.js";
import { notificationWorker } from "./modules/notifications/notification.worker.js";

import { notificationCleanupQueue } from "./modules/notifications/notification-cleanup.queue.js";
import { notificationCleanupWorker } from "./modules/notifications/notification-cleanup.worker.js";
import { outboxDispatchQueue } from "./modules/notifications/outbox/outbox-dispatch.queue.js";

import {
  notificationEmailRecoveryQueue,
  scheduleEmailRecovery,
} from "./modules/notifications/notification-email-recovery.queue.js";

import {
  notificationEmailRecoveryWorker,
} from "./modules/notifications/notification-email-recovery.worker.js";

import { outboxDispatchWorker } from "./modules/notifications/outbox/outbox-dispatch.worker.js";

const startServer = async (): Promise<void> => {
  // Connect to MongoDB first.
  await connectDatabase();

  // Wait for the cleanup queue and worker to connect to Redis.
  await Promise.all([
    notificationCleanupQueue.waitUntilReady(),
    notificationCleanupWorker.waitUntilReady(),
  ]);

  // Schedule notification cleanup every 24 hours.
  await notificationCleanupQueue.upsertJobScheduler(
    "daily-notification-cleanup",
    {
      every: 24 * 60 * 60 * 1000,
    },
    {
      name: "cleanup-old-notifications",
      data: {},
    }
  );

  console.log("Daily notification cleanup scheduled.");


  await outboxDispatchQueue.waitUntilReady();
  await outboxDispatchWorker.waitUntilReady();

  await outboxDispatchQueue.upsertJobScheduler(
    "notification-outbox-dispatch-scheduler",
    {
      every: 10 * 1000,
    },
    {
      name: "dispatch-pending-outbox-events",
      data: {},
    }
  );

  console.log("Notification outbox dispatcher scheduled.");

  // Wait for email recovery queue and worker.
  await Promise.all([
    notificationEmailRecoveryQueue.waitUntilReady(),
    notificationEmailRecoveryWorker.waitUntilReady(),
  ]);

  console.log("Email recovery queue and worker connected.");

  // Register recurring email recovery scheduler.
  await scheduleEmailRecovery();


  // Wait until Redis queue and worker are ready.
  await Promise.all([
    notificationQueue.waitUntilReady(),
    notificationWorker.waitUntilReady(),
  ]);

  console.log("Redis notification queue and worker connected.");

  // Start Express only after required services are ready.
  const server = app.listen(env.PORT, () => {
    console.log(`BLUMS server running on http://localhost:${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
  });

  let isShuttingDown = false;

  const shutdown = (signal: string): void => {
    if (isShuttingDown) return;

    isShuttingDown = true;

    console.log(`${signal} received. Shutting down...`);

    server.close(async (error) => {
      try {
        if (error) {
          console.error("HTTP server shutdown error:", error);
        }

        // Close worker and queue connections.
        await Promise.all([
          notificationWorker.close(),
          notificationQueue.close(),

          notificationCleanupWorker.close(),
          notificationCleanupQueue.close(),

          outboxDispatchWorker.close(),
          outboxDispatchQueue.close(),

          notificationEmailRecoveryWorker.close(),
          notificationEmailRecoveryQueue.close(),
        ]);

        console.log("Notification worker and queue closed.");

        // Disconnect MongoDB.
        await mongoose.disconnect();

        console.log("Server and database connection closed.");

        process.exit(error ? 1 : 0);
      } catch (shutdownError) {
        console.error("Error during shutdown:", shutdownError);
        notificationEmailRecoveryWorker.close(),
          notificationEmailRecoveryQueue.close(),
          process.exit(1);
      }
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

startServer().catch(async (error) => {
  console.error("Failed to start BLUMS server:", error);

  // Clean up connections if startup fails.
  await Promise.allSettled([
    notificationWorker.close(),
    notificationQueue.close(),
    notificationCleanupWorker.close(),
    notificationCleanupQueue.close(),
    mongoose.disconnect(),
  ]);

  process.exit(1);
});
