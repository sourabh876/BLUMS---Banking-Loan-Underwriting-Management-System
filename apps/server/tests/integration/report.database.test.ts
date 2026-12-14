/**
 * BLUMS - Loan Reports Database Integration Tests
 * Part B: Decision & Analytics
 */

import {
  describe,
  it,
  before,
  after,
  beforeEach,
} from "node:test";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose, { Types } from "mongoose";

import {
  ReportType,
  ReportFormat,
  ApprovalStatus,
  type LoanSummary,
} from "@blums/shared";

import {
  ReportModel,
} from "../../src/modules/reports/report.model.js";

import {
  generateReport,
  getReportById,
  getReportsByApplicationId,
  getAllReports,
  getLoanSummary,
  ReportServiceError,
  type ReportDependencies,
} from "../../src/modules/reports/report.service.js";

import {
  LoanApplication,
} from "../../src/modules/loan-applications/loan-application.model.js";

import {
  ApprovalModel,
} from "../../src/modules/approval/approval.model.js";

import {
  RiskModel,
} from "../../src/modules/risk/risk.model.js";

import {
  exportReport,
} from "../../src/modules/reports/report.export.js";

// 1. Test configuration

const TEST_MONGO_URI = "mongodb://127.0.0.1:27017";

const TEST_DB_NAME =
  `blums_report_test_${randomUUID().replace(/-/g, "")}`;

const APPLICATION_ID = new Types.ObjectId().toHexString();
const USER_ID = new Types.ObjectId().toHexString();
const OTHER_APPLICATION_ID =
  new Types.ObjectId().toHexString();

// 2. Mock application data

const mockApplication = {
  applicationId: APPLICATION_ID,
  loanType: "PERSONAL",
  requestedAmount: 500000,
  status: "APPROVED",
};

const mockSummary: LoanSummary = {
  totalApplications: 10,
  approvedApplications: 6,
  rejectedApplications: 2,
  pendingApplications: 1,
  underReviewApplications: 1,
  onHoldApplications: 0,
  totalRequestedAmount: 5000000,
  totalApprovedAmount: 3000000,
  approvalRate: 60,
};

// 3. Trusted dependencies

const dependencies: ReportDependencies = {
  getApplicationById: async (applicationId) =>
    applicationId === APPLICATION_ID
      ? mockApplication
      : null,

  getLoanSummary: async () => mockSummary,
};

// 4. Database safety guard

function assertTestDatabase(): void {
  assert.equal(
    mongoose.connection.name,
    TEST_DB_NAME,
  );

  assert.match(
    mongoose.connection.name,
    /^blums_report_test_[a-f0-9]{32}$/,
  );
}

// 5. Connect test database

before(async () => {
  await mongoose.connect(TEST_MONGO_URI, {
    dbName: TEST_DB_NAME,
    serverSelectionTimeoutMS: 5000,
  });

  assertTestDatabase();

  await Promise.all([
  ReportModel.init(),
  LoanApplication.init(),
  ApprovalModel.init(),
  RiskModel.init(),
]);
});

// 6. Clean test records before each test

beforeEach(async () => {
  assertTestDatabase();

  await Promise.all([
    ReportModel.deleteMany({}).exec(),
    LoanApplication.deleteMany({}).exec(),
    ApprovalModel.deleteMany({}).exec(),
    RiskModel.deleteMany({}).exec(),
  ]);
});

// 7. Cleanup test database

after(async () => {
  if (mongoose.connection.readyState === 1) {
    try {
      assertTestDatabase();

      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  }
});

// 8. Reusable report generator

const createTestReport = () =>
  generateReport(
    {
      reportType: ReportType.LOAN_APPLICATION,
      applicationId: APPLICATION_ID,
    },
    USER_ID,
    dependencies,
  );

const createSummaryReport = () =>
  generateReport(
    {
      reportType: ReportType.LOAN_SUMMARY,
    },
    USER_ID,
    dependencies,
  );

// 9. Report generation tests

describe("Loan Reports - Database Generation", () => {
  it("creates and persists a loan application report", async () => {
    const report = await createTestReport();

    assert.ok(report._id);

    assert.equal(
      report.reportType,
      ReportType.LOAN_APPLICATION,
    );

    assert.equal(report.applicationId, APPLICATION_ID);
    assert.equal(report.generatedBy, USER_ID);

    const stored = await ReportModel.findById(report._id);

    assert.ok(stored);
    assert.deepEqual(stored.data, mockApplication);
  });

  it("stores the report generation timestamp", async () => {
    const report = await createTestReport();

    assert.ok(report.generatedAt instanceof Date);
    assert.ok(report.createdAt instanceof Date);
    assert.ok(report.updatedAt instanceof Date);
  });

  it("creates and persists a loan summary report", async () => {
    const report = await createSummaryReport();

    assert.equal(
      report.reportType,
      ReportType.LOAN_SUMMARY,
    );

    assert.equal(report.applicationId, undefined);

    const stored = await ReportModel.findById(report._id);

    assert.ok(stored);
    assert.deepEqual(stored.data, mockSummary);
  });

  it("stores summary statistics correctly", async () => {
    const report = await createSummaryReport();

    const data = report.data as LoanSummary;

    assert.equal(data.totalApplications, 10);
    assert.equal(data.approvedApplications, 6);
    assert.equal(data.rejectedApplications, 2);
    assert.equal(data.approvalRate, 60);
    assert.equal(data.totalApprovedAmount, 3000000);
  });

  it("stores report filters correctly", async () => {
    const filters = {
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      loanType: "PERSONAL",
    };

    const report = await generateReport(
      {
        reportType: ReportType.LOAN_SUMMARY,
        filters,
      },
      USER_ID,
      dependencies,
    );

    assert.equal(report.filters?.startDate, filters.startDate);
    assert.equal(report.filters?.endDate, filters.endDate);
    assert.equal(report.filters?.loanType, filters.loanType);
  });

  it("passes filters to the summary dependency", async () => {
    const filters = {
      loanType: "PERSONAL",
    };

    await generateReport(
      {
        reportType: ReportType.LOAN_SUMMARY,
        filters,
      },
      USER_ID,
      {
        ...dependencies,

        getLoanSummary: async (receivedFilters) => {
          assert.deepEqual(receivedFilters, filters);

          return mockSummary;
        },
      },
    );
  });

  it("creates separate report history records", async () => {
    const first = await createTestReport();
    const second = await createTestReport();

    assert.notEqual(
      String(first._id),
      String(second._id),
    );

    assert.equal(
      await ReportModel.countDocuments({
        applicationId: APPLICATION_ID,
      }),
      2,
    );
  });

  it("rejects missing loan applications", async () => {
    await assert.rejects(
      () =>
        generateReport(
          {
            reportType: ReportType.LOAN_APPLICATION,
            applicationId: OTHER_APPLICATION_ID,
          },
          USER_ID,
          dependencies,
        ),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.status === 404,
    );

    assert.equal(
      await ReportModel.countDocuments(),
      0,
    );
  });
});

// 10. Report retrieval tests

describe("Loan Reports - Database Retrieval", () => {
  it("retrieves a report by report ID", async () => {
    const created = await createTestReport();

    const report = await getReportById(
      String(created._id),
    );

    assert.equal(
      String(report._id),
      String(created._id),
    );

    assert.deepEqual(report.data, mockApplication);
  });

  it("retrieves reports by application ID", async () => {
    await createTestReport();
    await createTestReport();
    await createSummaryReport();

    const reports =
      await getReportsByApplicationId(APPLICATION_ID);

    assert.equal(reports.length, 2);

    for (const report of reports) {
      assert.equal(report.applicationId, APPLICATION_ID);
    }
  });

  it("returns an empty list for unknown applications", async () => {
    const reports =
      await getReportsByApplicationId(
        OTHER_APPLICATION_ID,
      );

    assert.equal(reports.length, 0);
  });

  it("returns 404 for an unknown report ID", async () => {
    const reportId = new Types.ObjectId().toHexString();

    await assert.rejects(
      () => getReportById(reportId),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.status === 404,
    );
  });
});

// 11. Report pagination and filtering

describe("Loan Reports - Database Pagination", () => {
  it("retrieves all generated reports", async () => {
    await createTestReport();
    await createSummaryReport();

    const result = await getAllReports();

    assert.equal(result.reports.length, 2);
    assert.equal(result.pagination.total, 2);
  });

  it("applies pagination correctly", async () => {
    await createTestReport();
    await createTestReport();
    await createSummaryReport();

    const result = await getAllReports({
      page: 1,
      limit: 2,
    });

    assert.equal(result.reports.length, 2);
    assert.equal(result.pagination.total, 3);
    assert.equal(result.pagination.totalPages, 2);
  });

  it("retrieves the second page correctly", async () => {
    await createTestReport();
    await createTestReport();
    await createSummaryReport();

    const result = await getAllReports({
      page: 2,
      limit: 2,
    });

    assert.equal(result.reports.length, 1);
    assert.equal(result.pagination.page, 2);
  });

  it("filters reports by report type", async () => {
    await createTestReport();
    await createSummaryReport();

    const result = await getAllReports({
      reportType: ReportType.LOAN_SUMMARY,
    });

    assert.equal(result.reports.length, 1);

    assert.equal(
      result.reports[0]?.reportType,
      ReportType.LOAN_SUMMARY,
    );
  });

  it("filters reports by stored loan type", async () => {
    await generateReport(
      {
        reportType: ReportType.LOAN_SUMMARY,
        filters: {
          loanType: "PERSONAL",
        },
      },
      USER_ID,
      dependencies,
    );

    await createSummaryReport();

    const result = await getAllReports({
      loanType: "PERSONAL",
    });

    assert.equal(result.reports.length, 1);
  });

  it("returns empty pagination when no reports exist", async () => {
    const result = await getAllReports();

    assert.equal(result.reports.length, 0);
    assert.equal(result.pagination.total, 0);
    assert.equal(result.pagination.totalPages, 0);
  });
});

// 12. Report export tests

describe("Loan Reports - Database Export", () => {
  it("exports reports in JSON format", async () => {
    const report = await createTestReport();

    const result = await exportReport(
      String(report._id),
      ReportFormat.JSON,
    );

    assert.equal(result.format, ReportFormat.JSON);
    assert.equal(result.contentType, "application/json");
    assert.ok(result.fileName.endsWith(".json"));
    assert.equal(typeof result.content, "string");

    const content = JSON.parse(result.content as string);

    assert.equal(content.reportId, String(report._id));
    assert.deepEqual(content.data, mockApplication);
  });

  it("exports reports in CSV format", async () => {
    const report = await createTestReport();

    const result = await exportReport(
      String(report._id),
      ReportFormat.CSV,
    );

    assert.equal(result.format, ReportFormat.CSV);
    assert.ok(result.fileName.endsWith(".csv"));
    assert.ok(result.contentType.includes("text/csv"));
    assert.equal(typeof result.content, "string");

    const content = result.content as string;

    assert.ok(content.startsWith("Field,Value"));
    assert.ok(content.includes("LOAN_APPLICATION"));
    assert.ok(content.includes(APPLICATION_ID));
  });

  it("exports reports in PDF format", async () => {
    const report = await createTestReport();

    const result = await exportReport(
      String(report._id),
      ReportFormat.PDF,
    );

    assert.equal(result.format, ReportFormat.PDF);
    assert.equal(result.contentType, "application/pdf");
    assert.ok(result.fileName.endsWith(".pdf"));

    assert.ok(result.content instanceof Uint8Array);

    const buffer = Buffer.from(result.content);

    assert.ok(buffer.length > 0);

    assert.equal(
      buffer.subarray(0, 4).toString(),
      "%PDF",
    );
  });

  it("defaults export format to JSON", async () => {
    const report = await createTestReport();

    const result = await exportReport(
      String(report._id),
    );

    assert.equal(result.format, ReportFormat.JSON);
  });

  it("rejects export for an unknown report", async () => {
    const reportId = new Types.ObjectId().toHexString();

    await assert.rejects(
      () => exportReport(reportId, ReportFormat.PDF),
      (error: unknown) =>
        error instanceof ReportServiceError &&
        error.status === 404,
    );
  });
});

  // 13. Actual loan summary calculation tests

describe("Loan Reports - Actual Summary", () => {

  // Test 1: Empty database

  it("returns zero totals when no applications exist", async () => {
    const summary = await getLoanSummary();

    assert.equal(summary.totalApplications, 0);
    assert.equal(summary.approvedApplications, 0);
    assert.equal(summary.totalRequestedAmount, 0);
    assert.equal(summary.totalApprovedAmount, 0);
    assert.equal(summary.approvalRate, 0);
  });

  // Test 2: Pending application

  it("calculates pending application totals correctly", async () => {
    assertTestDatabase();

    await LoanApplication.collection.insertOne({
      _id: new Types.ObjectId(APPLICATION_ID),
      requestedAmount: 500000,
      status: "SUBMITTED",
    });

    const summary = await getLoanSummary();

    assert.equal(summary.totalApplications, 1);
    assert.equal(summary.pendingApplications, 1);
    assert.equal(summary.totalRequestedAmount, 500000);
    assert.equal(summary.totalApprovedAmount, 0);
    assert.equal(summary.approvalRate, 0);
  });

  // Test 3: Approved amount unavailable

  it("returns null when approved lending amounts are unavailable", async () => {
    assertTestDatabase();

    await LoanApplication.collection.insertOne({
      _id: new Types.ObjectId(APPLICATION_ID),
      requestedAmount: 500000,
      status: "SUBMITTED",
    });

    await ApprovalModel.collection.insertOne({
      applicationId: new Types.ObjectId(APPLICATION_ID),
      status: ApprovalStatus.APPROVED,
    });

    const summary = await getLoanSummary();

    assert.equal(summary.totalApplications, 1);
    assert.equal(summary.approvedApplications, 1);
    assert.equal(summary.totalRequestedAmount, 500000);
    assert.equal(summary.totalApprovedAmount, null);
    assert.equal(summary.approvalRate, 100);
  });

  // Test 4: Exclude draft applications

  it("excludes draft applications from summary totals", async () => {
    assertTestDatabase();

    await LoanApplication.collection.insertOne({
      _id: new Types.ObjectId(APPLICATION_ID),
      requestedAmount: 500000,
      status: "DRAFT",
    });

    const summary = await getLoanSummary();

    assert.equal(summary.totalApplications, 0);
    assert.equal(summary.totalRequestedAmount, 0);
    assert.equal(summary.totalApprovedAmount, 0);
  });

  // Test 5: Mixed application summary

  it("calculates approval percentage correctly", async () => {
    assertTestDatabase();

    await LoanApplication.collection.insertMany([
  {
    _id: new Types.ObjectId(APPLICATION_ID),
    applicationNumber: "TEST-APP-001",
    requestedAmount: 500000,
    status: "SUBMITTED",
  },
  {
    _id: new Types.ObjectId(OTHER_APPLICATION_ID),
    applicationNumber: "TEST-APP-002",
    requestedAmount: 300000,
    status: "SUBMITTED",
  },
]);

    await ApprovalModel.collection.insertOne({
      applicationId: new Types.ObjectId(APPLICATION_ID),
      status: ApprovalStatus.APPROVED,
    });

    const summary = await getLoanSummary();

    assert.equal(summary.totalApplications, 2);
    assert.equal(summary.approvedApplications, 1);
    assert.equal(summary.pendingApplications, 1);
    assert.equal(summary.totalRequestedAmount, 800000);
    assert.equal(summary.totalApprovedAmount, null);
    assert.equal(summary.approvalRate, 50);
  });
});