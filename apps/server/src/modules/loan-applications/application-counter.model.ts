
import mongoose, { Schema } from "mongoose";

const applicationCounterSchema = new Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    sequence: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    versionKey: false,
  }
);

export const ApplicationCounter = mongoose.model(
  "ApplicationCounter",
  applicationCounterSchema
);
