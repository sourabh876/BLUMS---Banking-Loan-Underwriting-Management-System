import { notificationCleanupQueue } from "../modules/notifications/notification-cleanup.queue.js";

const inspectScheduler = async (): Promise<void> => {
  try {
    const schedulers = await notificationCleanupQueue.getJobSchedulers();

    console.log("Registered cleanup schedulers:", schedulers.length);

    for (const scheduler of schedulers) {
      console.log(scheduler);
    }
  } catch (error) {
    console.error("Failed to inspect cleanup scheduler:", error);
  } finally {
    await notificationCleanupQueue.close();
  }
};

inspectScheduler();