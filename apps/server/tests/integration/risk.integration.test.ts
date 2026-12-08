import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";

import express, {
  type Request,
  type RequestHandler,
} from "express";

import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  createRiskRouter,
  type RiskRouteDependencies,
} from "../../src/modules/risk/risk.routes.js";

import {
  createOrUpdateRisk,
  getRiskById,
  getRiskByApplicationId,
  getAllRiskEvaluations,
  RiskServiceError,
} from "../../src/modules/risk/risk.service.js";

import {
  createApiRouter,
} from "../../src/routes/index.js";

// 1. Test identifiers

const APPLICATION_ID = "507f1f77bcf86cd799439011";
const ANALYST_ID = "507f1f77bcf86cd799439012";
const RISK_ID = "507f1f77bcf86cd799439013";

const OTHER_APPLICATION_ID =
  "507f1f77bcf86cd799439014";

const OTHER_RISK_ID =
  "507f1f77bcf86cd799439015";

// 2. Test authentication contract

type TestRole = "ANALYST" | "APPROVER" | "APPLICANT" | "ADMIN";

type TestRequest = Request & {
  user?: {
    id: string;
    role: TestRole;
  };
};

const tokens: Record<string, TestRole> = {
  "analyst-token": "ANALYST",
  "approver-token": "APPROVER",
  "applicant-token": "APPLICANT",
  "admin-token": "ADMIN",
};

// 3. Simulated authentication

const authenticate: RequestHandler = (req, res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      code: "UNAUTHORIZED",
    });

    return;
  }

  const token = authorization.slice(7);
  const role = Object.hasOwn(tokens, token)
    ? tokens[token]
    : undefined;

  if (!role) {
    res.status(401).json({
      success: false,
      code: "INVALID_TOKEN",
    });

    return;
  }

  (req as TestRequest).user = {
    id: ANALYST_ID,
    role,
  };

  next();
};

// 4. Simulated authorization

const authorizeRoles = (
  ...roles: TestRole[]
): RequestHandler => {
  return (req, res, next) => {
    const role = (req as TestRequest).user?.role;

    if (!role || !roles.includes(role)) {
      res.status(403).json({
        success: false,
        code: "FORBIDDEN",
      });

      return;
    }

    next();
  };
};

const authorizeApplicationAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  const applicationId =
    req.params.applicationId ?? req.body?.applicationId;

  if (applicationId === OTHER_APPLICATION_ID) {
    res.status(403).json({
      success: false,
      code: "APPLICATION_ACCESS_DENIED",
    });

    return;
  }

  next();
};

const authorizeRiskAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  if (req.params.id === OTHER_RISK_ID) {
    res.status(403).json({
      success: false,
      code: "RISK_ACCESS_DENIED",
    });

    return;
  }

  next();
};

// 5. Test dependencies

const dependencies: RiskRouteDependencies = {
  authenticate,

  authorizeWrite: authorizeRoles("ANALYST", "ADMIN"),

  authorizeRead: authorizeRoles(
    "ANALYST",
    "APPROVER",
    "ADMIN",
  ),

  authorizeApplicationAccess,

  authorizeRiskAccess,

  authorizeListAccess: authorizeRoles("ADMIN"),

  getApplicationById: async (applicationId) => ({
    applicationId,
    creditScore: 850,
  }),

  getRiskPolicy: async () => ({
    minCreditScore: 650,
    maxFOIR: 50,
    minEmploymentDurationMonths: 12,
    minResidualIncome: 10000,
    lowRiskMinScore: 75,
    mediumRiskMinScore: 50,
  }),
};

// 6. Test server helpers

const startServer = async (
  app: ReturnType<typeof express>,
): Promise<Server> => {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve(server);
    });

    server.once("error", reject);
  });
};

const stopServer = async (
  server: Server,
): Promise<void> => {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
};

const getBaseUrl = (server: Server): string => {
  const address = server.address() as AddressInfo;

  return `http://127.0.0.1:${address.port}/api/v1`;
};

const request = async (
  baseUrl: string,
  path: string,
  method = "GET",
  token?: string,
  body?: unknown,
) => {
  const headers: Record<string, string> = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
};

// 7. Central API router tests

describe("Risk Evaluation - Central API Router", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();

    app.use(express.json());
    app.use("/api/v1", createApiRouter());

    server = await startServer(app);
    baseUrl = getBaseUrl(server);
  });

  after(async () => {
    await stopServer(server);
  });

  it("returns the API welcome response", async () => {
    const result = await request(baseUrl, "/");

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);
  });

  it("blocks risk routes without dependencies", async () => {
    const result = await request(baseUrl, "/risk");

    assert.equal(result.status, 503);
    assert.equal(result.body.success, false);

    assert.equal(
      result.body.code,
      "RISK_INTEGRATION_PENDING",
    );
  });

  it("blocks risk calculation without dependencies", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      { applicationId: APPLICATION_ID },
    );

    assert.equal(result.status, 503);

    assert.equal(
      result.body.code,
      "RISK_INTEGRATION_PENDING",
    );
  });

  it("preserves financial assessment protection", async () => {
    const result = await request(baseUrl, "/assessment");

    assert.equal(result.status, 503);

    assert.equal(
      result.body.code,
      "SECURITY_INTEGRATION_PENDING",
    );
  });

  it("preserves eligibility calculator protection", async () => {
    const result = await request(baseUrl, "/eligibility");

    assert.equal(result.status, 503);

    assert.equal(
      result.body.code,
      "ELIGIBILITY_INTEGRATION_PENDING",
    );
  });
});

// 8. Protected API tests

describe("Risk Evaluation - Protected API", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();

    app.use(express.json());

    app.use(
      "/api/v1",
      createApiRouter({
        risk: dependencies,
      }),
    );

    server = await startServer(app);
    baseUrl = getBaseUrl(server);
  });

  after(async () => {
    await stopServer(server);
  });

  // Authentication

  it("rejects unauthenticated calculations", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      undefined,
      { applicationId: APPLICATION_ID },
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, "UNAUTHORIZED");
  });

  it("rejects invalid authentication tokens", async () => {
    const result = await request(
      baseUrl,
      "/risk",
      "GET",
      "invalid-token",
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, "INVALID_TOKEN");
  });

  it("rejects unauthenticated record access", async () => {
    const result = await request(
      baseUrl,
      `/risk/${RISK_ID}`,
    );

    assert.equal(result.status, 401);
  });

  // Authorization

  it("prevents applicants from calculating risk", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "applicant-token",
      { applicationId: APPLICATION_ID },
    );

    assert.equal(result.status, 403);
  });

  it("prevents approvers from modifying risk", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "approver-token",
      { applicationId: APPLICATION_ID },
    );

    assert.equal(result.status, 403);
  });

  it("prevents applicants from reading risk records", async () => {
    const result = await request(
      baseUrl,
      `/risk/${RISK_ID}`,
      "GET",
      "applicant-token",
    );

    assert.equal(result.status, 403);
  });

  it("prevents unauthorized global list access", async () => {
    const result = await request(
      baseUrl,
      "/risk",
      "GET",
      "analyst-token",
    );

    assert.equal(result.status, 403);
  });

  it("prevents unauthorized application calculations", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      { applicationId: OTHER_APPLICATION_ID },
    );

    assert.equal(result.status, 403);

    assert.equal(
      result.body.code,
      "APPLICATION_ACCESS_DENIED",
    );
  });

  it("prevents unauthorized application reads", async () => {
    const result = await request(
      baseUrl,
      `/risk/application/${OTHER_APPLICATION_ID}`,
      "GET",
      "analyst-token",
    );

    assert.equal(result.status, 403);
  });

  it("prevents unauthorized risk record access", async () => {
    const result = await request(
      baseUrl,
      `/risk/${OTHER_RISK_ID}`,
      "GET",
      "analyst-token",
    );

    assert.equal(result.status, 403);

    assert.equal(
      result.body.code,
      "RISK_ACCESS_DENIED",
    );
  });

  // Request validation

  it("rejects missing application IDs", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      {},
    );

    assert.equal(result.status, 400);
    assert.equal(result.body.code, "VALIDATION_ERROR");
  });

  it("rejects invalid application IDs", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      { applicationId: "invalid-id" },
    );

    assert.equal(result.status, 400);
  });

  it("rejects client-supplied risk scores", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      {
        applicationId: APPLICATION_ID,
        totalScore: 100,
      },
    );

    assert.equal(result.status, 400);
  });

  it("rejects client-supplied risk grades", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      {
        applicationId: APPLICATION_ID,
        riskGrade: "LOW",
      },
    );

    assert.equal(result.status, 400);
  });

  it("rejects client-supplied credit scores", async () => {
    const result = await request(
      baseUrl,
      "/risk/calculate",
      "POST",
      "analyst-token",
      {
        applicationId: APPLICATION_ID,
        creditScore: 900,
      },
    );

    assert.equal(result.status, 400);
  });

  it("rejects invalid risk record IDs", async () => {
    const result = await request(
      baseUrl,
      "/risk/invalid-id",
      "GET",
      "analyst-token",
    );

    assert.equal(result.status, 400);
    assert.equal(result.body.code, "VALIDATION_ERROR");
  });

  it("rejects invalid application lookup IDs", async () => {
    const result = await request(
      baseUrl,
      "/risk/application/invalid-id",
      "GET",
      "analyst-token",
    );

    assert.equal(result.status, 400);
  });

  it("rejects invalid pagination parameters", async () => {
    const result = await request(
      baseUrl,
      "/risk?page=0&limit=101",
      "GET",
      "admin-token",
    );

    assert.equal(result.status, 400);
    assert.equal(result.body.code, "VALIDATION_ERROR");
  });
});

// 9. Service protection tests

describe("Risk Evaluation - Service Protection", () => {
  it("rejects invalid application identifiers", async () => {
    await assert.rejects(
      () =>
        createOrUpdateRisk(
          { applicationId: "invalid-id" },
          ANALYST_ID,
          dependencies,
        ),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "INVALID_APPLICATION_ID" &&
        error.statusCode === 400,
    );
  });

  it("rejects invalid analyst identifiers", async () => {
    await assert.rejects(
      () =>
        createOrUpdateRisk(
          { applicationId: APPLICATION_ID },
          "invalid-analyst",
          dependencies,
        ),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "INVALID_ANALYST_ID" &&
        error.statusCode === 400,
    );
  });

  it("rejects invalid risk identifiers", async () => {
    await assert.rejects(
      () => getRiskById("invalid-id"),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "INVALID_RISK_ID" &&
        error.statusCode === 400,
    );
  });

  it("rejects invalid application lookup identifiers", async () => {
    await assert.rejects(
      () => getRiskByApplicationId("invalid-id"),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "INVALID_APPLICATION_ID" &&
        error.statusCode === 400,
    );
  });

  it("rejects invalid service pagination", async () => {
    await assert.rejects(
      () => getAllRiskEvaluations({ page: 0, limit: 101 }),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "INVALID_PAGINATION" &&
        error.statusCode === 400,
    );
  });

  it("rejects missing service providers", async () => {
    const invalidDependencies = {
      ...dependencies,
      getRiskPolicy: undefined,
    } as unknown as RiskRouteDependencies;

    await assert.rejects(
      () =>
        createOrUpdateRisk(
          { applicationId: APPLICATION_ID },
          ANALYST_ID,
          invalidDependencies,
        ),

      (error: unknown) =>
        error instanceof RiskServiceError &&
        error.code === "RISK_DEPENDENCY_UNAVAILABLE" &&
        error.statusCode === 503,
    );
  });

  it("rejects router creation without authentication", () => {
    const invalidDependencies = {
      ...dependencies,
      authenticate: undefined,
    } as unknown as RiskRouteDependencies;

    assert.throws(
      () => createRiskRouter(invalidDependencies),
      /Missing risk middleware: authenticate/,
    );
  });

  it("rejects router creation without authorization", () => {
    const invalidDependencies = {
      ...dependencies,
      authorizeWrite: undefined,
    } as unknown as RiskRouteDependencies;

    assert.throws(
      () => createRiskRouter(invalidDependencies),
      /Missing risk middleware: authorizeWrite/,
    );
  });

  it("rejects router creation without policy provider", () => {
    const invalidDependencies = {
      ...dependencies,
      getRiskPolicy: undefined,
    } as unknown as RiskRouteDependencies;

    assert.throws(
      () => createRiskRouter(invalidDependencies),
      /Missing risk service dependencies/,
    );
  });
});