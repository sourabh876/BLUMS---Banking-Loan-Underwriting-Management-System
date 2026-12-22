
import type { ClientSession } from "mongoose";

import {
  OutboxEvent,
  type OutboxEventType,
} from "./outbox-event.model.js";

interface CreateOutboxEventInput {
  eventType: OutboxEventType;
  eventKey: string;
  aggregateId: string;

  payload: {
    email: string;
    title: string;
    message: string;
  };
}

export const createOutboxEvent = async (
  input: CreateOutboxEventInput,
  session: ClientSession
) => {
  const [event] = await OutboxEvent.create(
    [
      {
        eventType: input.eventType,
        eventKey: input.eventKey,
        aggregateType: "DOCUMENT",
        aggregateId: input.aggregateId,
        payload: input.payload,
        status: "PENDING",
        availableAt: new Date(),
      },
    ],
    { session }
  );

  if (!event) {
    throw new Error("Failed to create outbox event.");
  }

  return event;
};
