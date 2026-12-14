
/**
 * BLUMS - Eligibility Integration Tests
 * Part B: Decision & Analytics
 */

import {
  describe,
  it,
  before,
  after,
} from "node:test";

import assert from "node:assert/strict";

import express, {
  type Request,
  type RequestHandler,
} from "express";

import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  createApiRouter,
} from "../../src/routes/index.js";

import {
  createEligibilityRouter,
  type EligibilityRouteDependencies,
} from "../../src/modules/eligibility/eligibility.routes.js";

import {
  EligibilityServiceError,
  eligibilityService,
} from "../../src/modules/eligibility/eligibility.service.js";

import {
  MOCK_APPLICATION_ID,
  MOCK_ANALYST_ID,
} from "../fixtures/mock-eligibility.js";

// 1. Test-only authentication contract

type TestRequest = Omit<Request, "authUser"> & {
  authUser?: {
    id: string;
    email: string;
    role: string;
    status: "ACTIVE";
  };
};

// 2. Test-only authentication middleware

const authenticate: RequestHandler = (
  req,
  res,
  next,
) => {
  const token = req.headers.authorization;

  if (
    token !== "Bearer test-analyst" &&
    token !== "Bearer test-viewer"
  ) {
    res.status(401).json({
      success: false,
      code: "UNAUTHORIZED",
    });

    return;
  }

(req as TestRequest).authUser = {
  id: MOCK_ANALYST_ID,
  email: "analyst@example.com",
  status: "ACTIVE",
  role:
    token === "Bearer test-analyst"
      ? "CREDIT_ANALYST"
      : "VIEWER",
};

  next();
};

// 3. Test-only write authorization

const authorizeWrite: RequestHandler = (
  req,
  res,
  next,
) => {
 if (
  (req as TestRequest).authUser?.role !==
  "CREDIT_ANALYST"
) {
    res.status(403).json({
      success: false,
      code: "FORBIDDEN",
    });

    return;
  }

  next();
};

// 4. Test-only read authorization

const authorizeRead: RequestHandler = (
  _req,
  _res,
  next,
) => {
  next();
};

// 5. Test-only record access authorization

const authorizeRecordAccess: RequestHandler = (
  req,
  res,
  next,
) => {
  if (req.headers["x-deny-access"] === "true") {
    res.status(403).json({
      success: false,
      code: "FORBIDDEN",
    });

    return;
  }

  next();
};

// 6. Create isolated test dependencies

const dependencies: EligibilityRouteDependencies = {
  authenticate,

  authorizeWrite,
  authorizeRead,

  authorizeApplicationAccess: authorizeRecordAccess,
  authorizeEligibilityAccess: authorizeRecordAccess,
  authorizeListAccess: authorizeWrite,

  getApplicationById: async () => null,
};

// 7. Test HTTP server

let server: Server;
let baseUrl: string;

const analystHeaders = {
  Authorization: "Bearer test-analyst",
};

const viewerHeaders = {
  Authorization: "Bearer test-viewer",
};

// 8. Start isolated Express application

before(async () => {
  const app = express();

  app.use(express.json());

  // Production-style fail-closed router
  app.use(
    "/api/v1",
    createApiRouter(),
  );

  // Isolated router for security testing
  app.use(
    "/test/eligibility",
    createEligibilityRouter(dependencies),
  );


await new Promise<void>((resolve, reject) => {
  server = app.listen(
    0,
    "127.0.0.1",
    (error?: Error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    },
  );
});


  const address =
    server.address() as AddressInfo;

  baseUrl =
    `http://127.0.0.1:${address.port}`;
});

// 9. Close test server

after(async () => {
  if (!server) return;

  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
});

// 10. Central API route tests

describe("Eligibility - Central API Router", () => {
  it("returns the API welcome response", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1`,
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.success, true);
  });

  it("blocks eligibility routes without dependencies", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/eligibility`,
    );

    assert.equal(response.status, 503);

    const body = await response.json();

    assert.equal(
      body.code,
      "ELIGIBILITY_INTEGRATION_PENDING",
    );
  });

  it("blocks calculation without configured dependencies", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/eligibility/calculate`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          applicationId: MOCK_APPLICATION_ID,
        }),
      },
    );

    assert.equal(response.status, 503);
  });

  it("preserves financial assessment protection", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/assessment/${MOCK_APPLICATION_ID}`,
    );

    assert.equal(response.status, 503);

    const body = await response.json();

    assert.equal(
      body.code,
      "SECURITY_INTEGRATION_PENDING",
    );
  });
});

// 11. Authentication and authorization tests

describe("Eligibility - API Security", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility`,
    );

    assert.equal(response.status, 401);
  });

  it("rejects invalid authentication tokens", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility`,
      {
        headers: {
          Authorization: "Bearer invalid-token",
        },
      },
    );

    assert.equal(response.status, 401);
  });

  it("prevents unauthorized eligibility calculations", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility/calculate`,
      {
        method: "POST",

        headers: {
          ...viewerHeaders,
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          applicationId: MOCK_APPLICATION_ID,
        }),
      },
    );

    assert.equal(response.status, 403);
  });

  it("prevents unauthorized global list access", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility`,
      {
        headers: viewerHeaders,
      },
    );

    assert.equal(response.status, 403);
  });

  it("prevents unauthorized application access", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility/application/${MOCK_APPLICATION_ID}/latest`,
      {
        headers: {
          ...analystHeaders,
          "x-deny-access": "true",
        },
      },
    );

    assert.equal(response.status, 403);
  });

  it("prevents unauthorized eligibility record access", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility/${MOCK_APPLICATION_ID}`,
      {
        headers: {
          ...analystHeaders,
          "x-deny-access": "true",
        },
      },
    );

    assert.equal(response.status, 403);
  });
});

// 12. API request validation tests

describe("Eligibility - API Validation", () => {
  it("rejects invalid calculation request body", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility/calculate`,
      {
        method: "POST",

        headers: {
          ...analystHeaders,
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          applicationId: "invalid",
        }),
      },
    );

    assert.equal(response.status, 400);

    const body = await response.json();

    assert.equal(
      body.code,
      "VALIDATION_ERROR",
    );
  });

  it("rejects invalid eligibility record ID", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility/123`,
      {
        headers: analystHeaders,
      },
    );

    assert.equal(response.status, 400);
  });

  it("rejects invalid pagination parameters", async () => {
    const response = await fetch(
      `${baseUrl}/test/eligibility?page=0&limit=500`,
      {
        headers: analystHeaders,
      },
    );

    assert.equal(response.status, 400);
  });
});

// 13. Service and dependency protection tests

describe("Eligibility - Service Protection", () => {
  it("rejects invalid application identifiers", async () => {
    await assert.rejects(
      () =>
        eligibilityService.getLatestEligibility(
          "invalid-id",
        ),

      (error: unknown) =>
        error instanceof EligibilityServiceError &&
        error.code === "INVALID_APPLICATION_ID" &&
        error.statusCode === 400,
    );
  });

  it("rejects router creation without authentication middleware", () => {
    const invalidDependencies = {
      ...dependencies,
      authenticate: undefined,
    } as unknown as EligibilityRouteDependencies;

    assert.throws(
      () =>
        createEligibilityRouter(
          invalidDependencies,
        ),

      /Missing eligibility middleware: authenticate/,
    );
  });
});
