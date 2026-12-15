
import mongoose from "mongoose";

import { connectDatabase } from "../config/database.js";
import { User } from "../modules/users/user.model.js";
import { notifyDocumentEvent } from "../modules/notifications/notification.service.js";

const testOutboxFlow = async (): Promise<void> => {
  try {
    await connectDatabase();

    const recipientEmail = process.env.TEST_NOTIFICATION_EMAIL
      ?.trim()
      .toLowerCase();

    if (!recipientEmail) {
      throw new Error(
        "Please provide TEST_NOTIFICATION_EMAIL."
      );
    }

    // Find an existing BLUMS user.
    const recipient = await User.findOne({
      email: recipientEmail,
    }).select("_id email");

    if (!recipient) {
      throw new Error("Test notification user not found.");
    }

    // Generate a test document ID.
    const testDocumentId = new mongoose.Types.ObjectId().toString();

    // Create notification and outbox event together.
    await notifyDocumentEvent({
      recipientId: recipient._id.toString(),
      title: "Outbox Integration Test",
      message:
        "This email was generated through the BLUMS transactional outbox.",
      type: "DOCUMENT_VERIFIED",
      targetId: testDocumentId,
    });

    console.log("Outbox integration test event created.");
    console.log("Recipient:", recipient.email);
    console.log("Test document ID:", testDocumentId);
  } catch (error) {
    console.error("Outbox integration test failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

testOutboxFlow();
