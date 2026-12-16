import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import app from "../../src/app.js";
import { User } from "../../src/modules/users/user.model.js";
import { LoanApplication } from "../../src/modules/loan-applications/loan-application.model.js";
import { generateAccessToken } from "../../src/modules/auth/token.utils.js";
import { createOrUpdateRisk } from "../../src/modules/risk/risk.service.js";

const APPLICATION_ID = "507f1f77bcf86cd799439011";
const ADMIN_ID = "507f1f77bcf86cd799439012";
const CUSTOMER_ID = "507f1f77bcf86cd799439099";

let server: Server;
let baseUrl: string;
let adminCookie: string;
let customerCookie: string;

describe("Risk Evaluation - API Integration", () => {
  before(async () => {
    adminCookie = `blums_access=${generateAccessToken({ userId: ADMIN_ID, role: "ADMIN" })}`;
    customerCookie = `blums_access=${generateAccessToken({ userId: CUSTOMER_ID, role: "CUSTOMER" })}`;

    mock.method(User, "findById", async (id: string) => ({
      id: String(id),
      email: id === ADMIN_ID ? "admin@example.com" : "customer@example.com",
      role: id === ADMIN_ID ? "ADMIN" : "CUSTOMER",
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

  it("rejects unauthenticated calculations", async () => {
    const response = await fetch(`${baseUrl}/api/v1/risk/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: APPLICATION_ID }),
    });
    assert.equal(response.status, 401);
  });

  it("rejects invalid authentication tokens", async () => {
    const response = await fetch(`${baseUrl}/api/v1/risk`, {
      headers: { Cookie: "blums_access=invalid-token" },
    });
    assert.equal(response.status, 401);
  });

  it("prevents applicants from calculating or reading risk", async () => {
    const postRes = await fetch(`${baseUrl}/api/v1/risk/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: customerCookie },
      body: JSON.stringify({ applicationId: APPLICATION_ID }),
    });
    assert.equal(postRes.status, 403);

    const getRes = await fetch(`${baseUrl}/api/v1/risk`, {
      headers: { Cookie: customerCookie },
    });
    assert.equal(getRes.status, 403);
  });

  it("rejects client-supplied risk grades", async () => {
    const response = await fetch(`${baseUrl}/api/v1/risk/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        applicationId: APPLICATION_ID,
        riskGrade: "LOW",
      }),
    });
    assert.equal(response.status, 400);
  });

  it("rejects invalid risk record IDs and pagination", async () => {
    const idRes = await fetch(`${baseUrl}/api/v1/risk/bad-id`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(idRes.status, 400);

    const pageRes = await fetch(`${baseUrl}/api/v1/risk?page=0`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(pageRes.status, 400);
  });

  it("rejects invalid application IDs in service", async () => {
    await assert.rejects(() =>
      createOrUpdateRisk({ applicationId: "invalid-id" }, ADMIN_ID)
    );
  });
});
