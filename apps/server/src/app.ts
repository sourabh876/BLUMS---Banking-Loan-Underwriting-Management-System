
import express from "express";
import cors from "cors";
import helmet from "helmet";
import {pinoHttp} from "pino-http";

import { env } from "./config/env.js";
import healthRoutes from "./modules/health/health.routes.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import cookieParser from "cookie-parser";


import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import loanProductRoutes from "./modules/loan-products/loan-product.routes.js";
import loanApplicationRoutes from "./modules/loan-applications/loan-application.routes.js";
import documentRoutes from "./modules/documents/document.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";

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
app.use(cookieParser());

app.use(pinoHttp());

app.get("/api/v1", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to BLUMS API",
  });
});

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", loanProductRoutes);
app.use("/api/v1", loanApplicationRoutes);
app.use("/api/v1", documentRoutes);
app.use("/api/v1/notifications", notificationRoutes);

app.use(errorHandler);

export default app;
