
import express from "express";
import cors from "cors";
import helmet from "helmet";
import {pinoHttp} from "pino-http";

import { env } from "./config/env.js";
import healthRoutes from "./modules/health/health.routes.js";
import { errorHandler } from "./middlewares/error.middleware.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(pinoHttp());

app.get("/api/v1", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to BLUMS API",
  });
});

app.use("/api/v1/health", healthRoutes);

app.use(errorHandler);

export default app;
