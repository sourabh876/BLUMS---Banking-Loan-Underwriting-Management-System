import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";
import { createApiRouter } from "./routes/index.js";
import { errorHandler } from "./middlewares/error.middleware.js";

// Part A routes
import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import loanProductRoutes from "./modules/loan-products/loan-product.routes.js";
import loanApplicationRoutes from "./modules/loan-applications/loan-application.routes.js";
import documentRoutes from "./modules/documents/document.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";

// Authentication and authorization
import { authenticate } from "./modules/auth/auth.middleware.js";
import { authorizeRoles } from "./modules/auth/role.middleware.js";

// Loan application model
import { LoanApplication } from "./modules/loan-applications/loan-application.model.js";

// Part B integration
import { authorizeApplicationAccess } from "./modules/assessment/assessment.routes.js";
import { authorizeEligibilityAccess } from "./modules/eligibility/eligibility.routes.js";
import { authorizeRiskAccess } from "./modules/risk/risk.routes.js";
import { authorizeApprovalAccess } from "./modules/approval/approval.routes.js";
import { authorizeReportAccess } from "./modules/reports/report.routes.js";
import { getLoanSummary } from "./modules/reports/report.service.js";

const app = express();

// 1. Security middleware
app.use(helmet());

// 2. CORS configuration
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);

// 3. Request body parsers
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 4. HTTP request logging
app.use(pinoHttp());

// 5. Part A routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", loanProductRoutes);
app.use("/api/v1", loanApplicationRoutes);
app.use("/api/v1", documentRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// 6. Part B authorization
const authorizePartBStaff = authorizeRoles(
  "ADMIN",
  "SUPER_ADMIN",
);

// 7. Central API router - Part B integration
app.use(
  "/api/v1",
  createApiRouter({
    // ==========================================
    // Financial Assessment
    // ==========================================

    assessment: {
      authenticate,

      authorizeWrite: authorizePartBStaff,
      authorizeRead: authorizePartBStaff,

      authorizeApplicationAccess,
    },

    // ==========================================
    // Eligibility Calculator
    // ==========================================

    eligibility: {
      authenticate,

      authorizeWrite: authorizePartBStaff,
      authorizeRead: authorizePartBStaff,
      authorizeListAccess: authorizePartBStaff,

      authorizeApplicationAccess,
      authorizeEligibilityAccess,

      getApplicationById: async (applicationId) => {
        const application = await LoanApplication
          .findOne({
            _id: applicationId,
            status: { $ne: "DRAFT" },
          })
          .select(
            "_id requestedAmount loanTenureMonths productSnapshot",
          )
          .lean();

        if (!application) {
          return null;
        }

        const product = application.productSnapshot;

        if (!product) {
          return null;
        }

        return {
          applicationId: String(application._id),

          loan: {
            loanType: product.category,

            requestedAmount:
              application.requestedAmount,

            // Estimated interest rate for affordability.
            annualInterestRate:
              product.maxInterestRate,

            tenureMonths:
              application.loanTenureMonths,
          },

          policy: {
            minLoanAmount:
              product.minAmount,

            maxLoanAmount:
              product.maxAmount,

            minTenureMonths:
              product.minTenureMonths,

            maxTenureMonths:
              product.maxTenureMonths,
          },
        };
      },
    },

// Risk Evaluation


risk: {
  authenticate,

  authorizeWrite: authorizePartBStaff,
  authorizeRead: authorizePartBStaff,
  authorizeListAccess: authorizePartBStaff,

  authorizeApplicationAccess,
  authorizeRiskAccess,

  getApplicationById: async (applicationId) => {
    const application = await LoanApplication
      .findOne({
        _id: applicationId,
        status: { $ne: "DRAFT" },
      })
      .select("_id")
      .lean();

    if (!application) {
      return null;
    }

    return {
      applicationId: String(application._id),
    };
  },
},
    // Approval Workflow

    approval: {
      authenticate,

      authorizeWrite: authorizePartBStaff,
      authorizeRead: authorizePartBStaff,
      authorizeReview: authorizePartBStaff,
      authorizeDecision: authorizePartBStaff,
      authorizeListAccess: authorizePartBStaff,

      authorizeApplicationAccess,
      authorizeApprovalAccess,

      getAuthenticatedUserId: (req) =>
        req.authUser?.id,

      getApplicationById: async (applicationId) => {
        const application = await LoanApplication
          .findById(applicationId)
          .select("_id status")
          .lean();

        if (
          !application ||
          application.status === "DRAFT"
        ) {
          return null;
        }

        return {
          applicationId: String(application._id),
        };
      },
    },

    // ==========================================
    // Loan Reports
    // ==========================================

    reports: {
      authenticate,
      authorizeReportAccess,

      getAuthenticatedUserId: (req) =>
        req.authUser?.id,

      getApplicationById: async (applicationId) => {
        return LoanApplication.findOne({
          _id: applicationId,
          status: { $ne: "DRAFT" },
        })
          .select(
            "_id applicationNumber requestedAmount loanTenureMonths status productSnapshot createdAt updatedAt",
          )
          .lean();
      },

      getLoanSummary,
    },
  }),
);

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