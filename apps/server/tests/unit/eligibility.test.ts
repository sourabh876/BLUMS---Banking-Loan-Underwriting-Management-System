
/**
 * BLUMS - Eligibility Unit Tests
 * Part B: Decision & Analytics
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calculateEMI,
  calculateFOIR,
  calculateLoanAmount,
  calculateEligibility,
} from "../../src/modules/eligibility/eligibility.calculator.js";

import {
  eligibilityInputSchema,
  eligibilityPolicySchema,
} from "@blums/shared";

import {
  calculateEligibilityBodySchema,
  eligibilityIdParamsSchema,
  eligibilityQuerySchema,
} from "../../src/modules/eligibility/eligibility.validation.js";

import {
  createMockEligibilityInput,
  createMockEligibilityPolicy,
  MOCK_APPLICATION_ID,
} from "../fixtures/mock-eligibility.js";

// 1. EMI calculation tests

describe("Eligibility - EMI Calculation", () => {
  it("calculates EMI for a standard loan", () => {
    const emi = calculateEMI(500000, 10, 60);

    assert.equal(
      Number(emi.toFixed(2)),
      10623.52,
    );
  });

  it("handles zero-interest loans", () => {
    assert.equal(
      calculateEMI(120000, 0, 12),
      10000,
    );
  });

  it("returns zero for zero principal", () => {
    assert.equal(
      calculateEMI(0, 10, 60),
      0,
    );
  });

  it("rejects negative principal", () => {
    assert.throws(
      () => calculateEMI(-500000, 10, 60),
      RangeError,
    );
  });

  it("rejects negative interest rate", () => {
    assert.throws(
      () => calculateEMI(500000, -10, 60),
      RangeError,
    );
  });

  it("rejects zero tenure", () => {
    assert.throws(
      () => calculateEMI(500000, 10, 0),
      RangeError,
    );
  });

  it("rejects non-finite principal", () => {
    assert.throws(
      () => calculateEMI(Infinity, 10, 60),
      RangeError,
    );
  });
});

// 2. FOIR calculation tests

describe("Eligibility - FOIR Calculation", () => {
  it("calculates FOIR correctly", () => {
    assert.equal(
      calculateFOIR(10000, 50000),
      20,
    );
  });

  it("returns zero when existing debt is zero", () => {
    assert.equal(
      calculateFOIR(0, 50000),
      0,
    );
  });

  it("returns null for zero income", () => {
    assert.equal(
      calculateFOIR(10000, 0),
      null,
    );
  });

  it("rejects negative debt", () => {
    assert.throws(
      () => calculateFOIR(-10000, 50000),
      RangeError,
    );
  });

  it("rejects negative income", () => {
    assert.throws(
      () => calculateFOIR(10000, -50000),
      RangeError,
    );
  });
});

// 3. Loan amount calculation tests

describe("Eligibility - Loan Amount Calculation", () => {
  it("calculates affordable loan principal", () => {
    const emi = calculateEMI(
      500000,
      10,
      60,
    );

    const amount = calculateLoanAmount(
      emi,
      10,
      60,
    );

    assert.ok(
      Math.abs(amount - 500000) < 0.01,
    );
  });

  it("handles zero-interest loan amounts", () => {
    assert.equal(
      calculateLoanAmount(10000, 0, 12),
      120000,
    );
  });

  it("returns zero when EMI capacity is zero", () => {
    assert.equal(
      calculateLoanAmount(0, 10, 60),
      0,
    );
  });
});

// 4. Eligibility decision tests

describe("Eligibility - Business Rules", () => {
  it("returns ELIGIBLE for a qualified applicant", () => {
    const result = calculateEligibility(
      createMockEligibilityInput(),
    );

    assert.equal(
      result.status,
      "ELIGIBLE",
    );

    assert.equal(
      result.metrics.recommendedLoanAmount,
      500000,
    );
  });

  it("calculates financial metrics correctly", () => {
    const result = calculateEligibility(
      createMockEligibilityInput(),
    );

    assert.equal(
      result.metrics.disposableIncome,
      25000,
    );

    assert.equal(
      result.metrics.currentFOIR,
      20,
    );

    assert.equal(
      result.metrics.projectedFOIR,
      41.25,
    );

    assert.equal(
      result.metrics.maxEligibleEMI,
      15000,
    );

    assert.equal(
      result.metrics.requestedEMI,
      10623.52,
    );

    assert.equal(
      result.metrics.residualIncomeAfterEMI,
      14376.48,
    );
  });

  it("returns conditional eligibility for excessive requested amount", () => {
    const input = createMockEligibilityInput();

    input.loan.requestedAmount = 900000;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "CONDITIONALLY_ELIGIBLE",
    );

    assert.ok(
      result.metrics.recommendedLoanAmount <
        input.loan.requestedAmount,
    );
  });

  it("rejects insufficient monthly income", () => {
    const input = createMockEligibilityInput();

    input.financials.totalMonthlyIncome = 20000;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );

    assert.ok(
      result.reasons.some(
        (reason) =>
          reason.code === "INSUFFICIENT_INCOME",
      ),
    );
  });

  it("rejects applicants below minimum age", () => {
    const input = createMockEligibilityInput();

    input.applicant.age = 18;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );
  });

  it("rejects excessive age at loan maturity", () => {
    const input = createMockEligibilityInput();

    input.applicant.age = 63;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );
  });

  it("rejects insufficient employment duration", () => {
    const input = createMockEligibilityInput();

    input.applicant.employmentDurationMonths = 6;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );
  });

  it("rejects tenure outside policy limits", () => {
    const input = createMockEligibilityInput();

    input.loan.tenureMonths = 180;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );
  });

  it("rejects applicants exceeding existing FOIR limit", () => {
    const input = createMockEligibilityInput();

    input.financials.totalMonthlyDebtPayments =
      30000;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );

    assert.equal(
      result.metrics.recommendedLoanAmount,
      0,
    );
  });

  it("handles zero monthly income safely", () => {
    const input = createMockEligibilityInput();

    input.financials.totalMonthlyIncome = 0;

    const result = calculateEligibility(input);

    assert.equal(
      result.status,
      "NOT_ELIGIBLE",
    );

    assert.equal(
      result.metrics.currentFOIR,
      null,
    );

    assert.equal(
      result.metrics.projectedFOIR,
      null,
    );
  });
});

// 5. Schema validation tests

describe("Eligibility - Schema Validation", () => {
  it("accepts valid eligibility input", () => {
    const result =
      eligibilityInputSchema.safeParse(
        createMockEligibilityInput(),
      );

    assert.equal(result.success, true);
  });

  it("rejects invalid loan policy limits", () => {
    const policy =
      createMockEligibilityPolicy();

    policy.maxLoanAmount = 10000;

    const result =
      eligibilityPolicySchema.safeParse(
        policy,
      );

    assert.equal(result.success, false);
  });

  it("accepts a valid application ID", () => {
    const result =
      calculateEligibilityBodySchema.safeParse({
        applicationId: MOCK_APPLICATION_ID,
      });

    assert.equal(result.success, true);
  });

  it("rejects invalid eligibility ID", () => {
    const result =
      eligibilityIdParamsSchema.safeParse({
        eligibilityId: "123",
      });

    assert.equal(result.success, false);
  });

  it("validates pagination defaults and rejects invalid values", () => {
    const defaults =
      eligibilityQuerySchema.parse({});

    assert.equal(defaults.page, 1);
    assert.equal(defaults.limit, 10);
    assert.equal(defaults.sortBy, "calculatedAt");
    assert.equal(defaults.sortOrder, "desc");

    const invalid =
      eligibilityQuerySchema.safeParse({
        page: "0",
        limit: "500",
      });

    assert.equal(invalid.success, false);
  });
});
