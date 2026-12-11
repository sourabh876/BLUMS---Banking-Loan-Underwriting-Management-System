import {Redis} from "ioredis";
import { env } from "./env.js";

// Creates a Redis connection for BullMQ.
export const createRedisConnection = () => {
  const redis = new Redis({
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    ...(env.REDIS_PASSWORD
      ? { password: env.REDIS_PASSWORD }
      : {}),
    maxRetriesPerRequest: null,
  });

  redis.on("error", (error) => {
    console.error("Redis connection error:", error.message);
  });

  return redis;
};
