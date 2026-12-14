import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ZodError } from "zod";
import type { } from "../../src/types/express.js";
import { ReportType } from "@blums/shared";

import {
  createReportRouter,
  type ReportRouteDependencies,
} from "../../src/modules/reports/report.routes.js";

import {
  ReportServiceError,
} from "../../src/modules/reports/report.service.js";

import {
  createApiRouter,
} from "../../src/routes/index.js";

const applicationId = "507f1f77bcf86cd799439011";

let server: Server;
let baseUrl: string;

// 1. Mock authentication
const authenticate: RequestHandler = (
  req,
  res,
  next,
) => {
  const token = req.headers.authorization;

  if (
    token !== "Bearer admin-token" &&
    token !== "Bearer applicant-token"
  ) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  req.authUser = {
    id: token === "Bearer admin-token"
      ? "test-admin"
      : "test-applicant",
    email: token === "Bearer admin-token"
      ? "admin@example.com"
      : "applicant@example.com",
    role: token === "Bearer admin-token"
      ? "ADMIN"
      : "CUSTOMER",
    status: "ACTIVE",
  };
  next();
};

// 2. Mock authorization
const authorizeReportAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  if (req.authUser?.role !== "ADMIN") {
    res.status(403).json({
      success: false,
      message: "Forbidden",
    });
    return;
  }

  next();
};

// 3. Mock dependencies
const dependencies: ReportRouteDependencies = {
  authenticate,
  authorizeReportAccess,

  getAuthenticatedUserId: (req) => req.authUser?.id,

  getApplicationById: async () => null,

  getLoanSummary: async () => {
    throw new Error("Unexpected database operation");
  },
};

// 4. Test error handler
const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next,
) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
    });
    return;
  }

  if (error instanceof ReportServiceError) {
    res.status(error.status).json({
      success: false,
      code: error.code,
      message: error.message,
    });
    return;
  }

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

// 5. Start test server
before(async () => {
  const app = express();

  app.use(express.json());

  app.use(
    "/api/v1",
    createApiRouter({ reports: dependencies }),
  );

  app.use(
    "/unconfigured/api/v1",
    createApiRouter(),
  );

  app.use(errorHandler);

  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", (error?: Error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  const address = server.address() as AddressInfo;

  baseUrl = `http://127.0.0.1:${address.port}`;
});

// 6. Stop test server
after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
});

// 7. Request helper
const request = (
  path: string,
  method = "GET",
  token?: string,
  body?: unknown,
) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  });

const validInput = {
  reportType: ReportType.LOAN_APPLICATION,
  applicationId,
};

// 8. Central API integration
describe("Loan Reports - Central API Router", () => {
  it("returns API welcome response", async () => {
    const response = await request("/api/v1");

    assert.equal(response.status, 200);
  });

  it("blocks reports without configured dependencies", async () => {
    const response = await request(
      "/unconfigured/api/v1/reports",
    );

    assert.equal(response.status, 503);

    const body = await response.json() as {
      code: string;
    };

    assert.equal(
      body.code,
      "REPORT_INTEGRATION_PENDING",
    );
  });
});

// 9. Authentication tests
describe("Loan Reports - Authentication", () => {
  it("rejects unauthenticated report generation", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      undefined,
      validInput,
    );

    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated report listing", async () => {
    const response = await request("/api/v1/reports");

    assert.equal(response.status, 401);
  });

  it("rejects invalid authentication tokens", async () => {
    const response = await request(
      "/api/v1/reports",
      "GET",
      "invalid-token",
    );

    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated report retrieval", async () => {
    const response = await request(
      `/api/v1/reports/${applicationId}`,
    );

    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated application reports", async () => {
    const response = await request(
      `/api/v1/reports/application/${applicationId}`,
    );

    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated report exports", async () => {
    const response = await request(
      `/api/v1/reports/${applicationId}/export`,
    );

    assert.equal(response.status, 401);
  });
});

// 10. Authorization tests
describe("Loan Reports - Authorization", () => {
  it("prevents applicants from generating reports", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      "applicant-token",
      validInput,
    );

    assert.equal(response.status, 403);
  });

  it("prevents applicants from listing reports", async () => {
    const response = await request(
      "/api/v1/reports",
      "GET",
      "applicant-token",
    );

    assert.equal(response.status, 403);
  });

  it("prevents applicants from accessing reports", async () => {
    const response = await request(
      `/api/v1/reports/${applicationId}`,
      "GET",
      "applicant-token",
    );

    assert.equal(response.status, 403);
  });

  it("prevents applicants from accessing application reports", async () => {
    const response = await request(
      `/api/v1/reports/application/${applicationId}`,
      "GET",
      "applicant-token",
    );

    assert.equal(response.status, 403);
  });

  it("prevents applicants from exporting reports", async () => {
    const response = await request(
      `/api/v1/reports/${applicationId}/export`,
      "GET",
      "applicant-token",
    );

    assert.equal(response.status, 403);
  });
});

// 11. API validation tests
describe("Loan Reports - API Validation", () => {
  it("rejects invalid report types", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      "admin-token",
      { reportType: "INVALID" },
    );

    assert.equal(response.status, 400);
  });

  it("rejects missing application IDs", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      "admin-token",
      { reportType: ReportType.APPROVAL },
    );

    assert.equal(response.status, 400);
  });

  it("rejects invalid report IDs", async () => {
    const response = await request(
      "/api/v1/reports/invalid",
      "GET",
      "admin-token",
    );

    assert.equal(response.status, 400);
  });

  it("rejects invalid application IDs", async () => {
    const response = await request(
      "/api/v1/reports/application/invalid",
      "GET",
      "admin-token",
    );

    assert.equal(response.status, 400);
  });

  it("rejects invalid pagination", async () => {
    const response = await request(
      "/api/v1/reports?page=0&limit=101",
      "GET",
      "admin-token",
    );

    assert.equal(response.status, 400);
  });

  it("rejects unsupported export formats", async () => {
    const response = await request(
      `/api/v1/reports/${applicationId}/export?format=XML`,
      "GET",
      "admin-token",
    );

    assert.equal(response.status, 400);
  });

  it("rejects client-supplied report data", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      "admin-token",
      {
        ...validInput,
        data: { approved: true },
      },
    );

    assert.equal(response.status, 400);
  });

  it("returns 404 for missing loan applications", async () => {
    const response = await request(
      "/api/v1/reports",
      "POST",
      "admin-token",
      validInput,
    );

    assert.equal(response.status, 404);
  });
});

// 12. Router security protection
describe("Loan Reports - Router Protection", () => {
  it("rejects missing authentication middleware", () => {
    assert.throws(() =>
      createReportRouter({
        ...dependencies,
        authenticate: undefined,
      } as unknown as ReportRouteDependencies),
    );
  });

  it("rejects missing authorization middleware", () => {
    assert.throws(() =>
      createReportRouter({
        ...dependencies,
        authorizeReportAccess: undefined,
      } as unknown as ReportRouteDependencies),
    );
  });

  it("rejects missing application dependencies", () => {
    assert.throws(() =>
      createReportRouter({
        ...dependencies,
        getApplicationById: undefined,
      } as unknown as ReportRouteDependencies),
    );
  });
});