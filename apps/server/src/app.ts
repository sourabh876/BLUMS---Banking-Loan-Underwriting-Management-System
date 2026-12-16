import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error.middleware.js";

// Part A routes
import healthRoutes from "./modules/health/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import loanProductRoutes from "./modules/loan-products/loan-product.routes.js";
import loanApplicationRoutes from "./modules/loan-applications/loan-application.routes.js";
import documentRoutes from "./modules/documents/document.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";

// Part B routes
import assessmentRoutes from "./modules/assessment/assessment.routes.js";
import eligibilityRoutes from "./modules/eligibility/eligibility.routes.js";
import riskRoutes from "./modules/risk/risk.routes.js";
import approvalRoutes from "./modules/approval/approval.routes.js";
import reportRoutes from "./modules/reports/report.routes.js";

const app = express();

// 1. Security middleware
app.use(helmet());

// 2. CORS configuration
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// 3. Request body parsers
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 4. HTTP request logging
app.use(pinoHttp());

// 5. Base & Health routes
app.get("/api/v1", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to BLUMS API",
  });
});
app.use("/api/v1/health", healthRoutes);

// 6. Part A routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", loanProductRoutes);
app.use("/api/v1", loanApplicationRoutes);
app.use("/api/v1", documentRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// 7. Part B routes
app.use("/api/v1/assessment", assessmentRoutes);
app.use("/api/v1/eligibility", eligibilityRoutes);
app.use("/api/v1/risk", riskRoutes);
app.use("/api/v1/approval", approvalRoutes);
app.use("/api/v1/reports", reportRoutes);

// 8. Unknown route handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
    code: "ROUTE_NOT_FOUND",
  });
});

// 9. Global error handler
app.use(errorHandler);

export default app;
