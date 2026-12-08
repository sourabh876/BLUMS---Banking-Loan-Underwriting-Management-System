
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";
import { createApiRouter } from "./routes/index.js";
import { errorHandler } from "./middlewares/error.middleware.js";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);

// Request body parsers
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// HTTP request logging
app.use(pinoHttp());

// Central API router
app.use("/api/v1", createApiRouter());

// Handle unknown API routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
    code: "ROUTE_NOT_FOUND",
  });
});

// Global error handler
app.use(errorHandler);

export default app;
