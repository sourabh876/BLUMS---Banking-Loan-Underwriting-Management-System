import { Router, type RequestHandler } from "express";

import healthRoutes from "../modules/health/health.routes.js";

import {
  createAssessmentRouter,
  type AssessmentRouteDependencies,
} from "../modules/assessment/assessment.routes.js";

import {
  createEligibilityRouter,
  type EligibilityRouteDependencies,
} from "../modules/eligibility/eligibility.routes.js";

import {
  createRiskRouter,
  type RiskRouteDependencies,
} from "../modules/risk/risk.routes.js";

import {
  createApprovalRouter,
  type ApprovalRouteDependencies,
} from "../modules/approval/approval.routes.js";

import {
  createReportRouter,
  type ReportRouteDependencies,
} from "../modules/reports/report.routes.js";

// 1. API module dependencies
export interface ApiRouteDependencies {
  assessment?: AssessmentRouteDependencies;
  eligibility?: EligibilityRouteDependencies;
  risk?: RiskRouteDependencies;
  approval?: ApprovalRouteDependencies;
  reports?: ReportRouteDependencies;
}

// 2. Reusable fail-closed middleware
const integrationUnavailable = (
  message: string,
  code: string,
): RequestHandler => {
  return (_req, res): void => {
    res.status(503).json({
      success: false,
      message,
      code,
    });
  };
};

// 3. Create central API router
export const createApiRouter = (
  dependencies: ApiRouteDependencies = {},
): Router => {
  const router = Router();

  // API welcome endpoint
  router.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome to BLUMS API",
    });
  });

  // Health module
  router.use("/health", healthRoutes);

  // ==========================================
  // PART A - Core Banking Modules
  // ==========================================

  // Auth, Users, Loans, Applications,
  // Documents, Notifications, Audit, Admin

  // ==========================================
  // PART B - Decision & Analytics
  // ==========================================

  // 4. Financial Assessment module
  if (dependencies.assessment) {
    router.use(
      "/assessment",
      createAssessmentRouter(dependencies.assessment),
    );
  } else {
    router.use(
      "/assessment",
      integrationUnavailable(
        "Financial assessment security integration is pending",
        "SECURITY_INTEGRATION_PENDING",
      ),
    );
  }

  // 5. Eligibility Calculator module
  if (dependencies.eligibility) {
    router.use(
      "/eligibility",
      createEligibilityRouter(dependencies.eligibility),
    );
  } else {
    router.use(
      "/eligibility",
      integrationUnavailable(
        "Eligibility calculator integration is pending",
        "ELIGIBILITY_INTEGRATION_PENDING",
      ),
    );
  }

  // 6. Risk Evaluation module
  if (dependencies.risk) {
    router.use(
      "/risk",
      createRiskRouter(dependencies.risk),
    );
  } else {
    router.use(
      "/risk",
      integrationUnavailable(
        "Risk evaluation integration is pending",
        "RISK_INTEGRATION_PENDING",
      ),
    );
  }

  // 7. Approval Workflow module
  if (dependencies.approval) {
    router.use(
      "/approval",
      createApprovalRouter(dependencies.approval),
    );
  } else {
    router.use(
      "/approval",
      integrationUnavailable(
        "Approval workflow integration is pending",
        "APPROVAL_INTEGRATION_PENDING",
      ),
    );
  }

  // 8. Loan Reports module
  if (dependencies.reports) {
    router.use(
      "/reports",
      createReportRouter(dependencies.reports),
    );
  } else {
    router.use(
      "/reports",
      integrationUnavailable(
        "Loan reports integration is pending",
        "REPORT_INTEGRATION_PENDING",
      ),
    );
  }

  return router;
};

export default createApiRouter;