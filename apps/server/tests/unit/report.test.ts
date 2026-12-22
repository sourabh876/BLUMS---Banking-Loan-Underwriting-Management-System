import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ReportType,
  ReportFormat,
  reportInputSchema,
  reportQuerySchema,
  reportFiltersSchema,
  reportIdParamsSchema,
  reportApplicationParamsSchema,
  reportExportQuerySchema,
} from "@blums/shared";

import {
  generateReport,
  getReportById,
  getReportsByApplicationId,
  ReportServiceError,
  type ReportDependencies,
} from "../../src/modules/reports/report.service.js";

const applicationId = "507f1f77bcf86cd799439011";

// 1. Report input validation
describe("Loan Reports - Input Validation", () => {
  it("accepts a valid application report", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.LOAN_APPLICATION,
      applicationId,
    });

    assert.equal(result.success, true);
  });

  it("accepts a financial assessment report", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.FINANCIAL_ASSESSMENT,
      applicationId,
    });

    assert.equal(result.success, true);
  });

  it("accepts an eligibility report", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.ELIGIBILITY,
      applicationId,
    });

    assert.equal(result.success, true);
  });

  it("accepts an approval report", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.APPROVAL,
      applicationId,
    });

    assert.equal(result.success, true);
  });

  it("accepts a loan summary without application ID", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.LOAN_SUMMARY,
    });

    assert.equal(result.success, true);
  });

  it("rejects a missing application ID", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.LOAN_APPLICATION,
    });

    assert.equal(result.success, false);
  });

  it("rejects an invalid application ID", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.APPROVAL,
      applicationId: "invalid-id",
    });

    assert.equal(result.success, false);
  });

  it("rejects application ID for summary reports", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.LOAN_SUMMARY,
      applicationId,
    });

    assert.equal(result.success, false);
  });

  it("rejects an invalid report type", () => {
    const result = reportInputSchema.safeParse({
      reportType: "INVALID",
      applicationId,
    });

    assert.equal(result.success, false);
  });

  it("defaults report format to JSON", () => {
    const result = reportInputSchema.parse({
      reportType: ReportType.LOAN_SUMMARY,
    });

    assert.equal(result.format, ReportFormat.JSON);
  });

  it("rejects client-supplied report data", () => {
    const result = reportInputSchema.safeParse({
      reportType: ReportType.LOAN_SUMMARY,
      data: { approvedApplications: 100 },
    });

    assert.equal(result.success, false);
  });
});

// 2. Report filter validation
describe("Loan Reports - Filters", () => {
  it("accepts a valid date range", () => {
    const result = reportFiltersSchema.safeParse({
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    assert.equal(result.success, true);
  });

  it("accepts equal start and end dates", () => {
    const result = reportFiltersSchema.safeParse({
      startDate: "2026-12-09",
      endDate: "2026-12-09",
    });

    assert.equal(result.success, true);
  });

  it("rejects an invalid date range", () => {
    const result = reportFiltersSchema.safeParse({
      startDate: "2026-12-31",
      endDate: "2026-01-01",
    });

    assert.equal(result.success, false);
  });

  it("rejects an invalid date format", () => {
    const result = reportFiltersSchema.safeParse({
      startDate: "09-12-2026",
    });

    assert.equal(result.success, false);
  });

  it("rejects an empty loan type", () => {
    const result = reportFiltersSchema.safeParse({
      loanType: "",
    });

    assert.equal(result.success, false);
  });

  it("rejects an invalid approval status", () => {
    const result = reportFiltersSchema.safeParse({
      approvalStatus: "INVALID",
    });

    assert.equal(result.success, false);
  });

  it("rejects an invalid risk grade", () => {
    const result = reportFiltersSchema.safeParse({
      riskGrade: "INVALID",
    });

    assert.equal(result.success, false);
  });
});

// 3. Report pagination validation
describe("Loan Reports - Pagination", () => {
  it("applies default pagination", () => {
    const result = reportQuerySchema.parse({});

    assert.equal(result.page, 1);
    assert.equal(result.limit, 10);
  });

  it("accepts valid pagination", () => {
    const result = reportQuerySchema.parse({
      page: "2",
      limit: "20",
    });

    assert.equal(result.page, 2);
    assert.equal(result.limit, 20);
  });

  it("rejects page zero", () => {
    assert.equal(
      reportQuerySchema.safeParse({ page: 0 }).success,
      false,
    );
  });

  it("rejects negative page numbers", () => {
    assert.equal(
      reportQuerySchema.safeParse({ page: -1 }).success,
      false,
    );
  });

  it("rejects fractional page numbers", () => {
    assert.equal(
      reportQuerySchema.safeParse({ page: 1.5 }).success,
      false,
    );
  });

  it("rejects limit above 100", () => {
    assert.equal(
      reportQuerySchema.safeParse({ limit: 101 }).success,
      false,
    );
  });

  it("rejects zero limit", () => {
    assert.equal(
      reportQuerySchema.safeParse({ limit: 0 }).success,
      false,
    );
  });
});

// 4. Report identifier validation
describe("Loan Reports - ID Validation", () => {
  it("accepts a valid report ID", () => {
    assert.equal(
      reportIdParamsSchema.safeParse({
        reportId: applicationId,
      }).success,
      true,
    );
  });

  it("rejects an invalid report ID", () => {
    assert.equal(
      reportIdParamsSchema.safeParse({
        reportId: "123",
      }).success,
      false,
    );
  });

  it("accepts a valid application ID", () => {
    assert.equal(
      reportApplicationParamsSchema.safeParse({
        applicationId,
      }).success,
      true,
    );
  });

  it("rejects an invalid application ID", () => {
    assert.equal(
      reportApplicationParamsSchema.safeParse({
        applicationId: "invalid",
      }).success,
      false,
    );
  });
});

// 5. Report export format validation
describe("Loan Reports - Export Validation", () => {
  for (const format of Object.values(ReportFormat)) {
    it(`accepts ${format} export format`, () => {
      const result = reportExportQuerySchema.safeParse({
        format,
      });

      assert.equal(result.success, true);
    });
  }

  it("rejects unsupported export formats", () => {
    const result = reportExportQuerySchema.safeParse({
      format: "XML",
    });

    assert.equal(result.success, false);
  });

  it("defaults export format to JSON", () => {
    const result = reportExportQuerySchema.parse({});

    assert.equal(result.format, ReportFormat.JSON);
  });
});

// 6. Report service protection
describe("Loan Reports - Service Protection", () => {
  const dependencies: ReportDependencies = {
    getApplicationById: async () => null,

    getLoanSummary: async () => {
      throw new Error("Unexpected summary request");
    },
  };

  const input = {
    reportType: ReportType.LOAN_APPLICATION,
    applicationId,
  };

  it("rejects an empty report generator", async () => {
    await assert.rejects(
      () => generateReport(input, "", dependencies),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.code === "INVALID_USER",
    );
  });

  it("rejects unavailable dependencies", async () => {
    await assert.rejects(
      () =>
        generateReport(
          input,
          "test-user",
          {} as ReportDependencies,
        ),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.status === 503,
    );
  });

  it("rejects a missing loan application", async () => {
    await assert.rejects(
      () =>
        generateReport(
          input,
          "test-user",
          dependencies,
        ),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.status === 404,
    );
  });

  it("rejects filters for non-summary reports", async () => {
    await assert.rejects(
      () =>
        generateReport(
          {
            ...input,
            filters: {
              loanType: "PERSONAL",
            },
          },
          "test-user",
          dependencies,
        ),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.code === "INVALID_REPORT_FILTERS",
    );
  });

  it("rejects an invalid report identifier", async () => {
    await assert.rejects(
      () => getReportById("invalid"),
      ReportServiceError,
    );
  });

  it("rejects an invalid application identifier", async () => {
    await assert.rejects(
      () => getReportsByApplicationId("invalid"),
      ReportServiceError,
    );
  });
});