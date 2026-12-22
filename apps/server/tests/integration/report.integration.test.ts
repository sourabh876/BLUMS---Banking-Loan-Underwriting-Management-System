import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import app from "../../src/app.js";
import { User } from "../../src/modules/users/user.model.js";
import { LoanApplication } from "../../src/modules/loan-applications/loan-application.model.js";
import { generateAccessToken } from "../../src/modules/auth/token.utils.js";

const applicationId = "507f1f77bcf86cd799439011";
const adminId = "507f1f77bcf86cd799439012";
const customerId = "507f1f77bcf86cd799439099";

let server: Server;
let baseUrl: string;
let adminCookie: string;
let customerCookie: string;

describe("Loan Reports - API Integration", () => {
  before(async () => {
    adminCookie = `blums_access=${generateAccessToken({ userId: adminId, role: "ADMIN" })}`;
    customerCookie = `blums_access=${generateAccessToken({ userId: customerId, role: "CUSTOMER" })}`;

    mock.method(User, "findById", async (id: string) => ({
      id: String(id),
      email: id === adminId ? "admin@example.com" : "customer@example.com",
      role: id === adminId ? "ADMIN" : "CUSTOMER",
      status: "ACTIVE",
      isEmailVerified: true,
    }));

    mock.method(LoanApplication, "findOne", () => ({
      select: () => ({
        lean: async () => null,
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

  it("rejects unauthenticated report generation", async () => {
    const response = await fetch(`${baseUrl}/api/v1/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportType: "LOAN_SUMMARY" }),
    });
    assert.equal(response.status, 401);
  });

  it("rejects invalid authentication tokens", async () => {
    const response = await fetch(`${baseUrl}/api/v1/reports`, {
      headers: { Cookie: "blums_access=bad-token" },
    });
    assert.equal(response.status, 401);
  });

  it("prevents applicants from generating or listing reports", async () => {
    const postRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: customerCookie },
      body: JSON.stringify({ reportType: "LOAN_SUMMARY" }),
    });
    assert.equal(postRes.status, 403);

    const getRes = await fetch(`${baseUrl}/api/v1/reports`, {
      headers: { Cookie: customerCookie },
    });
    assert.equal(getRes.status, 403);
  });

  it("rejects invalid report types", async () => {
    const response = await fetch(`${baseUrl}/api/v1/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ reportType: "UNKNOWN_TYPE" }),
    });
    assert.equal(response.status, 400);
  });

  it("rejects invalid report IDs and export formats", async () => {
    const idRes = await fetch(`${baseUrl}/api/v1/reports/not-an-id`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(idRes.status, 400);

    const exportRes = await fetch(
      `${baseUrl}/api/v1/reports/${applicationId}/export?format=XML`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(exportRes.status, 400);
  });

  it("returns 404 for missing loan applications", async () => {
    const response = await fetch(`${baseUrl}/api/v1/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        reportType: "LOAN_APPLICATION",
        applicationId,
      }),
    });
    assert.equal(response.status, 404);
  });
});
