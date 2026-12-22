import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import app from "../../src/app.js";
import { User } from "../../src/modules/users/user.model.js";
import { LoanApplication } from "../../src/modules/loan-applications/loan-application.model.js";
import { generateAccessToken } from "../../src/modules/auth/token.utils.js";
import { eligibilityService } from "../../src/modules/eligibility/eligibility.service.js";
import { MOCK_APPLICATION_ID, MOCK_ANALYST_ID } from "../fixtures/mock-eligibility.js";

let server: Server;
let baseUrl: string;
let adminCookie: string;
let customerCookie: string;

describe("Eligibility - API Integration", () => {
  before(async () => {
    const adminToken = generateAccessToken({ userId: MOCK_ANALYST_ID, role: "ADMIN" });
    const customerToken = generateAccessToken({
      userId: "507f1f77bcf86cd799439099",
      role: "CUSTOMER",
    });

    adminCookie = `blums_access=${adminToken}`;
    customerCookie = `blums_access=${customerToken}`;

    mock.method(User, "findById", async (id: string) => ({
      id: String(id),
      email: id === MOCK_ANALYST_ID ? "admin@example.com" : "customer@example.com",
      role: id === MOCK_ANALYST_ID ? "ADMIN" : "CUSTOMER",
      status: "ACTIVE",
      isEmailVerified: true,
    }));

    mock.method(LoanApplication, "findById", () => ({
      select: () => ({
        lean: async () => ({ status: "SUBMITTED" }),
      }),
    }));

    server = await new Promise((resolve) => {
      const instance = app.listen(0, () => resolve(instance));
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    mock.restoreAll();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("rejects unauthenticated requests", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: MOCK_APPLICATION_ID }),
    });
    assert.equal(response.status, 401);
  });

  it("rejects invalid authentication tokens", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility`, {
      headers: { Cookie: "blums_access=invalid-token" },
    });
    assert.equal(response.status, 401);
  });

  it("prevents non-admin users from calculating eligibility", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility/calculate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({ applicationId: MOCK_APPLICATION_ID }),
    });
    assert.equal(response.status, 403);
  });

  it("prevents non-admin users from listing eligibility records", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility`, {
      headers: { Cookie: customerCookie },
    });
    assert.equal(response.status, 403);
  });

  it("rejects invalid calculation request body", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility/calculate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        applicationId: MOCK_APPLICATION_ID,
        remarks: 123,
      }),
    });
    assert.equal(response.status, 400);
  });

  it("rejects invalid eligibility record ID", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility/not-an-id`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(response.status, 400);
  });

  it("rejects invalid pagination parameters", async () => {
    const response = await fetch(`${baseUrl}/api/v1/eligibility?page=0&limit=500`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(response.status, 400);
  });

  it("rejects invalid application identifiers in service", async () => {
    await assert.rejects(
      () =>
        eligibilityService.createEligibility(
          { applicationId: "invalid-id" },
          MOCK_ANALYST_ID
        ),
      (error: unknown) => error instanceof Error
    );
  });
});
