
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import express, { type RequestHandler } from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type {} from "../../src/types/express.js";

import {
  createApprovalRouter,
  type ApprovalRouteDependencies,
} from "../../src/modules/approval/approval.routes.js";

const APPLICATION_ID = "507f1f77bcf86cd799439011";
const USER_ID = "507f1f77bcf86cd799439012";
const APPROVAL_ID = "507f1f77bcf86cd799439013";

const allow: RequestHandler = (_req, _res, next) => {
  next();
};

const deny: RequestHandler = (_req, res) => {
  res.status(403).json({
    success: false,
    message: "Access denied",
  });
};

const authenticate: RequestHandler = (req, res, next) => {
  const token = req.headers.authorization;

  if (token !== "Bearer valid-token") {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  req.authUser = {
    id: USER_ID,
    email: "admin@example.com",
    role: "ADMIN",
    status: "ACTIVE",
  };

  next();
};

function createDependencies(
  overrides: Partial<ApprovalRouteDependencies> = {}
): ApprovalRouteDependencies {
  return {
    authenticate,
    authorizeWrite: allow,
    authorizeRead: allow,
    authorizeReview: allow,
    authorizeDecision: allow,
    authorizeApplicationAccess: allow,
    authorizeApprovalAccess: allow,
    authorizeListAccess: allow,

    getAuthenticatedUserId: (req) => req.authUser?.id,

    getApplicationById: async () => null,

    ...overrides,
  };
}

function createTestApp(
  overrides: Partial<ApprovalRouteDependencies> = {}
) {
  const app = express();

  app.use(express.json());

  app.use(
    "/api/v1/approval",
    createApprovalRouter(createDependencies(overrides))
  );

  app.use(
    (
      error: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        error.name === "ZodError"
          ? 400
          : error.statusCode ?? error.status ?? 500;

      res.status(status).json({
        success: false,
        message: error.message,
      });
    }
  );

  return app;
}

async function startServer(app: express.Express) {
  const server = await new Promise<Server>((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => {
      resolve(instance);
    });
  });

  const address = server.address() as AddressInfo;

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}/api/v1/approval`,
  };
}

async function stopServer(server: Server) {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function request(
  baseUrl: string,
  path = "",
  method = "GET",
  body?: unknown,
  token: string | null = "valid-token"
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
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
}

// 1. Authentication Tests

describe("Approval API - Authentication", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    ({ server, baseUrl } = await startServer(createTestApp()));
  });

  after(async () => {
    await stopServer(server);
  });

  const endpoints = [
    {
      method: "POST",
      path: "",
      body: { applicationId: APPLICATION_ID },
    },
    {
      method: "GET",
      path: "",
    },
    {
      method: "GET",
      path: `/${APPROVAL_ID}`,
    },
    {
      method: "GET",
      path: `/application/${APPLICATION_ID}`,
    },
    {
      method: "PATCH",
      path: `/${APPROVAL_ID}/review`,
      body: {},
    },
    {
      method: "PATCH",
      path: `/${APPROVAL_ID}/decision`,
      body: { decision: "APPROVED" },
    },
  ];

  for (const endpoint of endpoints) {
    it(`rejects unauthenticated ${endpoint.method} ${endpoint.path}`, async () => {
      const result = await request(
        baseUrl,
        endpoint.path,
        endpoint.method,
        endpoint.body,
        null
      );

      assert.equal(result.status, 401);
      assert.equal(result.body.success, false);
    });
  }

  it("rejects an invalid authentication token", async () => {
    const result = await request(
      baseUrl,
      "",
      "GET",
      undefined,
      "invalid-token"
    );

    assert.equal(result.status, 401);
  });
});

// 2. Authorization Tests

describe("Approval API - Authorization", () => {
  const cases: {
    name: string;
    overrides: Partial<ApprovalRouteDependencies>;
    path: string;
    method: string;
    body?: unknown;
  }[] = [
    {
      name: "prevents unauthorized approval creation",
      overrides: { authorizeWrite: deny },
      path: "",
      method: "POST",
      body: { applicationId: APPLICATION_ID },
    },
    {
      name: "prevents unauthorized approval reading",
      overrides: { authorizeRead: deny },
      path: `/${APPROVAL_ID}`,
      method: "GET",
    },
    {
      name: "prevents unauthorized review",
      overrides: { authorizeReview: deny },
      path: `/${APPROVAL_ID}/review`,
      method: "PATCH",
      body: {},
    },
    {
      name: "prevents unauthorized decisions",
      overrides: { authorizeDecision: deny },
      path: `/${APPROVAL_ID}/decision`,
      method: "PATCH",
      body: { decision: "APPROVED" },
    },
    {
      name: "prevents unauthorized application access",
      overrides: { authorizeApplicationAccess: deny },
      path: `/application/${APPLICATION_ID}`,
      method: "GET",
    },
    {
      name: "prevents unauthorized approval access",
      overrides: { authorizeApprovalAccess: deny },
      path: `/${APPROVAL_ID}`,
      method: "GET",
    },
    {
      name: "prevents unauthorized global listing",
      overrides: { authorizeListAccess: deny },
      path: "",
      method: "GET",
    },
    {
      name: "prevents creation for unauthorized applications",
      overrides: { authorizeApplicationAccess: deny },
      path: "",
      method: "POST",
      body: { applicationId: APPLICATION_ID },
    },
  ];

  for (const testCase of cases) {
    it(testCase.name, async () => {
      const { server, baseUrl } = await startServer(
        createTestApp(testCase.overrides)
      );

      try {
        const result = await request(
          baseUrl,
          testCase.path,
          testCase.method,
          testCase.body
        );

        assert.equal(result.status, 403);
        assert.equal(result.body.success, false);
      } finally {
        await stopServer(server);
      }
    });
  }
});

// 3. Request Validation Tests

describe("Approval API - Request Validation", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    ({ server, baseUrl } = await startServer(createTestApp()));
  });

  after(async () => {
    await stopServer(server);
  });

  const invalidRequests = [
    {
      name: "rejects invalid application IDs",
      path: "",
      method: "POST",
      body: { applicationId: "invalid-id" },
    },
    {
      name: "rejects missing application IDs",
      path: "",
      method: "POST",
      body: {},
    },
    {
      name: "rejects client-supplied approval status",
      path: "",
      method: "POST",
      body: {
        applicationId: APPLICATION_ID,
        status: "APPROVED",
      },
    },
    {
      name: "rejects invalid approval IDs",
      path: "/invalid-id",
      method: "GET",
    },
    {
      name: "rejects invalid application route IDs",
      path: "/application/invalid-id",
      method: "GET",
    },
    {
      name: "rejects invalid review IDs",
      path: "/invalid-id/review",
      method: "PATCH",
      body: {},
    },
    {
      name: "rejects invalid decisions",
      path: `/${APPROVAL_ID}/decision`,
      method: "PATCH",
      body: { decision: "PENDING" },
    },
    {
      name: "rejects rejection without remarks",
      path: `/${APPROVAL_ID}/decision`,
      method: "PATCH",
      body: { decision: "REJECTED" },
    },
    {
      name: "rejects on-hold without remarks",
      path: `/${APPROVAL_ID}/decision`,
      method: "PATCH",
      body: { decision: "ON_HOLD" },
    },
    {
      name: "rejects excessive remarks",
      path: `/${APPROVAL_ID}/decision`,
      method: "PATCH",
      body: {
        decision: "APPROVED",
        remarks: "a".repeat(1001),
      },
    },
    {
      name: "rejects invalid pagination",
      path: "?page=0&limit=101",
      method: "GET",
    },
    {
      name: "rejects invalid status filters",
      path: "?status=INVALID",
      method: "GET",
    },
  ];

  for (const testCase of invalidRequests) {
    it(testCase.name, async () => {
      const result = await request(
        baseUrl,
        testCase.path,
        testCase.method,
        testCase.body
      );

      assert.equal(result.status, 400);
      assert.equal(result.body.success, false);
    });
  }
});

// 4. Dependency Protection Tests

describe("Approval API - Dependency Protection", () => {
  const requiredDependencies = [
    "authenticate",
    "authorizeWrite",
    "authorizeRead",
    "authorizeReview",
    "authorizeDecision",
    "authorizeApplicationAccess",
    "authorizeApprovalAccess",
    "authorizeListAccess",
    "getAuthenticatedUserId",
    "getApplicationById",
  ] as const;

  for (const dependency of requiredDependencies) {
    it(`rejects missing ${dependency} dependency`, () => {
      const dependencies = createDependencies();

      Reflect.deleteProperty(dependencies, dependency);

      assert.throws(() =>
        createApprovalRouter(dependencies)
      );
    });
  }
});
