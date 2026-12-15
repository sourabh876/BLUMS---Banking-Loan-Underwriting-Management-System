import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";
import { NotificationEmailDelivery } from "../modules/notifications/notification-email-delivery.model.js";

const inspectDeliveries = async (): Promise<void> => {
  try {
    await connectDatabase();

    const deliveries = await NotificationEmailDelivery.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    console.log("Total delivery records:", deliveries.length);
    console.log(JSON.stringify(deliveries, null, 2));
  } catch (error) {
    console.error("Inspection failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

inspectDeliveries();