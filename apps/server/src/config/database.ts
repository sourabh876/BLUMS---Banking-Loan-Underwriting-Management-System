import mongoose from "mongoose";
import { env } from "./env.js";
import { promises } from "node:dns";


export const connectDatabase = async (): Promise<void> => {
    try {
        await mongoose.connect(env.MONGO_URI)
        console.log(`MongoDB connected: ${mongoose.connection.host}`);
        console.log(`Database: ${mongoose.connection.name}`);
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        process.exit(1);
    }
}