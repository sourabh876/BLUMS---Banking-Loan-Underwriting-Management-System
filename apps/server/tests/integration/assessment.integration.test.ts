
/**
 * BLUMS - Financial Assessment Integration Tests
 * Part B: Decision & Analytics
 */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";

import express, {
  type Request,
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";

import mongoose from "mongoose";

import type {
  FinancialAssessment,
  FinancialAssessmentMetrics,
} from "@blums/shared";

import { createApiRouter } from "../../src/routes/index.js";

import {
  FinancialAssessmentModel,
} from "../../src/modules/assessment/assessment.model.js";

import type {
  AssessmentRouteDependencies,
} from "../../src/modules/assessment/assessment.routes.js";

import {
  TEST_APPLICATION_ID,
  TEST_ANALYST_ID,
  createMockAssessmentBody,
} from "../fixtures/mock-assessment.js";

// Test configuration

const TEST_MONGO_URI = "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = `blums_test_${randomUUID().replace(/-/g, "")}`;

const ASSESSMENT_PATH = `/api/v1/assessment/${TEST_APPLICATION_ID}`;
const MISSING_APPLICATION_ID = "BLUMS-TEST-MISSING-APP";

let server: Server | undefined;
let baseUrl: string;

// Type definitions

type TestRole = "CREDIT_ANALYST" | "APPROVER" | "ADMIN" | "APPLICANT";

interface TestUser {
  id: string;
  role: TestRole;
}

type TestRequest = Omit<Request, "authUser"> & {
  authUser?: TestUser & {
    email: string;
    status: "ACTIVE";
  };
};

type AssessmentBody = ReturnType<typeof createMockAssessmentBody>;

interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

interface ApiErrorResponse {
  success: false;
  code: string;
  message?: string;
  errors?: Array<{
    field: string;
    message: string;
  }>;
}

type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

interface HttpResult<T> {
  status: number;
  body: ApiResponse<T>;
}

// Test-only users and credentials

const TOKENS = {
  analyst: randomUUID(),
  approver: randomUUID(),
  admin: randomUUID(),
  applicant: randomUUID(),
  restricted: randomUUID(),
} as const;

const RESTRICTED_USER_ID = "TEST-RESTRICTED-ANALYST";

const testUsers = new Map<string, TestUser>([
  [TOKENS.analyst, {
    id: TEST_ANALYST_ID,
    role: "CREDIT_ANALYST",
  }],
  [TOKENS.approver, {
    id: "TEST-APPROVER",
    role: "APPROVER",
  }],
  [TOKENS.admin, {
    id: "TEST-ADMIN",
    role: "ADMIN",
  }],
  [TOKENS.applicant, {
    id: "TEST-APPLICANT",
    role: "APPLICANT",
  }],
  [TOKENS.restricted, {
    id: RESTRICTED_USER_ID,
    role: "CREDIT_ANALYST",
  }],
]);

const allowedApplications = new Set([
  TEST_APPLICATION_ID,
  MISSING_APPLICATION_ID,
]);

// Test-only authentication middleware

const authenticate: RequestHandler = (req, res, next) => {
  const authorization = req.headers.authorization;

  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : undefined;

  const user = token ? testUsers.get(token) : undefined;

  if (!user) {
    res.status(401).json({
      success: false,
      code: "UNAUTHORIZED",
      message: "Authentication is required",
    });
    return;
  }

 (req as TestRequest).authUser = {
  ...user,
  email: `${user.id.toLowerCase()}@example.com`,
  status: "ACTIVE",
};
  next();
};

// Test-only role authorization

const authorizeRoles = (...roles: TestRole[]): RequestHandler => {
  const allowedRoles = new Set(roles);

  return (req, res, next) => {
    const user = (req as TestRequest).authUser;

    if (!user || !allowedRoles.has(user.role)) {
      res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Access denied",
      });
      return;
    }

    next();
  };
};

// Test-only application access authorization

const authorizeApplicationAccess: RequestHandler = (req, res, next) => {
  const user = (req as TestRequest).authUser;
  const applicationId = req.params.applicationId;

  if (
    !user ||
    user.id === RESTRICTED_USER_ID ||
    typeof applicationId !== "string" ||
    !allowedApplications.has(applicationId)
  ) {
    res.status(403).json({
      success: false,
      code: "APPLICATION_ACCESS_DENIED",
      message: "Application access denied",
    });
    return;
  }

  next();
};

const securityDependencies: AssessmentRouteDependencies = {
  authenticate,
  authorizeWrite: authorizeRoles("CREDIT_ANALYST"),
  authorizeRead: authorizeRoles("CREDIT_ANALYST", "APPROVER", "ADMIN"),
  authorizeApplicationAccess,
};

// Reusable HTTP request helper

const request = async (
  method: "GET" | "POST",
  path: string,
  token?: string,
  body?: unknown,
): Promise<HttpResult<FinancialAssessment>> => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  const payload: unknown = await response.json();

  assert.ok(
    typeof payload === "object" &&
    payload !== null &&
    "success" in payload &&
    typeof payload.success === "boolean",
    "Invalid API response format",
  );

  return {
    status: response.status,
    body: payload as ApiResponse<FinancialAssessment>,
  };
};

// Reusable response assertions

const expectSuccess = <T>(
  result: HttpResult<T>,
  expectedStatus = 200,
): T => {
  assert.equal(result.status, expectedStatus);
  assert.ok(result.body.success, JSON.stringify(result.body));
  assert.ok(result.body.data);

  return result.body.data;
};

const expectError = <T>(
  result: HttpResult<T>,
  expectedStatus: number,
  expectedCode: string,
): void => {
  assert.equal(result.status, expectedStatus);
  assert.ok(!result.body.success);
  assert.equal(result.body.code, expectedCode);
};

// Reusable assessment creation helper

const createAssessment = async (
  overrides: Partial<AssessmentBody> = {},
): Promise<FinancialAssessment> => {
  const result = await request(
    "POST",
    ASSESSMENT_PATH,
    TOKENS.analyst,
    {
      ...createMockAssessmentBody(),
      ...overrides,
    },
  );

  return expectSuccess(result);
};

const findAssessment = () =>
  FinancialAssessmentModel.findOne({
    applicationId: TEST_APPLICATION_ID,
  }).exec();

// Database safety guard

const assertTestDatabase = (): void => {
  assert.equal(mongoose.connection.name, TEST_DB_NAME);

  assert.match(
    TEST_DB_NAME,
    /^blums_test_[a-f0-9]{32}$/,
    "Unsafe test database name",
  );
};

// Isolated Express application

const createTestApp = () => {
  const app = express();

  app.use(express.json({ limit: "1mb" }));

  app.use(
    "/api/v1",
    createApiRouter({
      assessment: securityDependencies,
    }),
  );

  app.use("/fallback-api/v1", createApiRouter());

  const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    next,
  ) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    console.error("Integration test error:", error);

    res.status(500).json({
      success: false,
      code: "INTERNAL_SERVER_ERROR",
    });
  };

  app.use(errorHandler);

  return app;
};

// Integration test suite

describe("Financial Assessment Integration", { concurrency: false }, () => {

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI, {
      dbName: TEST_DB_NAME,
      serverSelectionTimeoutMS: 5000,
    });

    assertTestDatabase();

    await FinancialAssessmentModel.init();

    const app = createTestApp();

    server = await new Promise<Server>((resolve, reject) => {
      const instance = app.listen(0, "127.0.0.1", () => {
        instance.removeListener("error", reject);
        resolve(instance);
      });

      instance.once("error", reject);
    });

    const address = server.address();

    assert.ok(address && typeof address !== "string");

    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    assertTestDatabase();
    await FinancialAssessmentModel.deleteMany({}).exec();
  });

  after(async () => {
    try {
      const activeServer = server;

      if (activeServer?.listening) {
        await new Promise<void>((resolve, reject) => {
          activeServer.close((error) => {
            if (error) {
              reject(error);
            } else {
              resolve();
            }
          });

          activeServer.closeAllConnections();
        });
      }
    } finally {
      try {
        if (mongoose.connection.readyState === 1) {
          assertTestDatabase();
          await mongoose.connection.dropDatabase();
        }
      } finally {
        await mongoose.disconnect();
      }
    }
  });

  // 1. Create and persist assessment

  it("creates and persists a financial assessment", async () => {
    const assessment = await createAssessment();

    assert.equal(assessment.applicationId, TEST_APPLICATION_ID);
    assert.equal(assessment.assessedBy, TEST_ANALYST_ID);
    assert.equal(assessment.status, "COMPLETED");
    assert.deepEqual(assessment.flags, []);

    const record = await findAssessment();

    assert.ok(record);
    assert.equal(record.assessedBy, TEST_ANALYST_ID);
    assert.equal(record.metrics.foir, 41.67);
  });

  // 2. Verify financial metrics

  it("returns correctly calculated financial metrics", async () => {
    const assessment = await createAssessment();

    const expectedMetrics: FinancialAssessmentMetrics = {
      totalMonthlyIncome: 60000,
      totalMonthlyExpenses: 20000,
      totalExistingEMI: 10000,
      totalMonthlyDebtPayments: 10000,
      totalMonthlyObligations: 25000,
      disposableIncome: 30000,
      foir: 41.67,
      dti: 13.33,
      savingsRatio: 66.67,
      totalAssets: 500000,
      totalLiabilities: 200000,
      netWorth: 300000,
    };

    assert.deepEqual(assessment.metrics, expectedMetrics);
  });

  // 3. Retrieve assessment

  it("retrieves an existing financial assessment", async () => {
    const created = await createAssessment();

    const result = await request(
      "GET",
      ASSESSMENT_PATH,
      TOKENS.approver,
    );

    const assessment = expectSuccess(result);

    assert.equal(assessment.id, created.id);
    assert.equal(assessment.applicationId, TEST_APPLICATION_ID);
  });

  // 4. Update without duplicates

  it("updates an assessment without creating duplicates", async () => {
    const created = await createAssessment();

    const updated = await createAssessment({
      proposedEMI: 20000,
      remarks: "Updated assessment",
    });

    assert.equal(updated.id, created.id);
    assert.equal(updated.proposedEMI, 20000);
    assert.equal(updated.metrics.foir, 50);

    const count = await FinancialAssessmentModel.countDocuments({
      applicationId: TEST_APPLICATION_ID,
    });

    assert.equal(count, 1);

    const record = await findAssessment();

    assert.ok(record);
    assert.equal(record.proposedEMI, 20000);
    assert.equal(record.remarks, "Updated assessment");
  });

  // 5. Reject invalid financial data

  it("rejects negative proposed EMI", async () => {
    const result = await request(
      "POST",
      ASSESSMENT_PATH,
      TOKENS.analyst,
      {
        ...createMockAssessmentBody(),
        proposedEMI: -5000,
      },
    );

    expectError(result, 400, "VALIDATION_ERROR");

    assert.equal(
      await FinancialAssessmentModel.countDocuments({}),
      0,
    );
  });

  // 6. Reject client-controlled calculated fields

  it("rejects client-supplied calculated fields", async () => {
    const result = await request(
      "POST",
      ASSESSMENT_PATH,
      TOKENS.analyst,
      {
        ...createMockAssessmentBody(),
        assessedBy: "FAKE-ANALYST",
        metrics: { foir: 0 },
        status: "COMPLETED",
      },
    );

    expectError(result, 400, "VALIDATION_ERROR");

    assert.equal(
      await FinancialAssessmentModel.countDocuments({}),
      0,
    );
  });

  // 7-11. Authentication and authorization scenarios

  const securityCases: ReadonlyArray<{
    name: string;
    method: "GET" | "POST";
    token?: string;
    status: number;
    code: string;
  }> = [
    {
      name: "rejects unauthenticated POST requests",
      method: "POST",
      status: 401,
      code: "UNAUTHORIZED",
    },
    {
      name: "rejects invalid authentication tokens",
      method: "GET",
      token: "invalid-test-token",
      status: 401,
      code: "UNAUTHORIZED",
    },
    {
      name: "prevents approvers from modifying assessments",
      method: "POST",
      token: TOKENS.approver,
      status: 403,
      code: "FORBIDDEN",
    },
    {
      name: "prevents applicants from reading assessments",
      method: "GET",
      token: TOKENS.applicant,
      status: 403,
      code: "FORBIDDEN",
    },
    {
      name: "rejects unauthorized application access",
      method: "GET",
      token: TOKENS.restricted,
      status: 403,
      code: "APPLICATION_ACCESS_DENIED",
    },
  ];

  for (const testCase of securityCases) {
    it(testCase.name, async () => {
      const result = await request(
        testCase.method,
        ASSESSMENT_PATH,
        testCase.token,
        testCase.method === "POST"
          ? createMockAssessmentBody()
          : undefined,
      );

      expectError(result, testCase.status, testCase.code);

      assert.equal(
        await FinancialAssessmentModel.countDocuments({}),
        0,
      );
    });
  }

  // 12. Assessment not found

  it("returns 404 when assessment does not exist", async () => {
    const result = await request(
      "GET",
      `/api/v1/assessment/${MISSING_APPLICATION_ID}`,
      TOKENS.analyst,
    );

    expectError(result, 404, "ASSESSMENT_NOT_FOUND");
  });

  // 13. Financial risk flags

  it("flags insufficient EMI capacity", async () => {
    const assessment = await createAssessment({
      proposedEMI: 50000,
    });

    assert.equal(assessment.status, "REQUIRES_REVIEW");

    assert.ok(
      assessment.flags.some(
        (flag) => flag.code === "INSUFFICIENT_EMI_CAPACITY",
      ),
    );
  });

  // 14. Fail-closed security fallback

  it("blocks assessment access when security is unavailable", async () => {
    const result = await request(
      "GET",
      `/fallback-api/v1/assessment/${TEST_APPLICATION_ID}`,
    );

    expectError(result, 503, "SECURITY_INTEGRATION_PENDING");
  });

  // 15. Authorized administrator access

  it("allows authorized administrators to retrieve assessments", async () => {
    const created = await createAssessment();

    const result = await request(
      "GET",
      ASSESSMENT_PATH,
      TOKENS.admin,
    );

    const assessment = expectSuccess(result);

    assert.equal(assessment.id, created.id);
    assert.equal(assessment.applicationId, TEST_APPLICATION_ID);
  });
});
