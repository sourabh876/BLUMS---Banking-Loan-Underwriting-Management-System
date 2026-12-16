
/**
 * BLUMS - Approval Workflow Database Integration Tests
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
  ApprovalStatus,
  RiskGrade,
} from "@blums/shared";

import {
  FinancialAssessmentModel,
} from "../../src/modules/assessment/assessment.model.js";

import {
  EligibilityModel,
} from "../../src/modules/eligibility/eligibility.model.js";

import {
  RiskModel,
} from "../../src/modules/risk/risk.model.js";

import {
  createOrUpdateRisk,
} from "../../src/modules/risk/risk.service.js";

import {
  ApprovalModel,
} from "../../src/modules/approval/approval.model.js";

import {
  createApproval,
  startApprovalReview,
  updateApprovalDecision as executeApprovalDecision,
  getApprovalById,
  getApprovalByApplicationId,
  getAllApprovals,
  ApprovalServiceError,
  type ApprovalDependencies,
} from "../../src/modules/approval/approval.service.js";

import {
  generateSanctionLetter,
} from "../../src/modules/approval/sanction-letter.service.js";

import {
  createMockAssessmentBody,
} from "../fixtures/mock-assessment.js";

// 1. Test configuration

const TEST_MONGO_URI = "mongodb://127.0.0.1:27017";

const TEST_DB_NAME =
  `blums_approval_test_${randomUUID().replace(/-/g, "")}`;

const APPLICATION_ID = new Types.ObjectId().toHexString();
const ANALYST_ID = new Types.ObjectId().toHexString();
const APPROVER_ID = new Types.ObjectId().toHexString();
const OTHER_USER_ID = new Types.ObjectId().toHexString();

// 2. Trusted dependencies

const dependencies: ApprovalDependencies = {
  getApplicationById: async (applicationId) => ({
    applicationId,
  }),
};

// 3. Database safety guard

function assertTestDatabase(): void {
  assert.equal(
    mongoose.connection.name,
    TEST_DB_NAME,
  );

  assert.match(
    TEST_DB_NAME,
    /^blums_approval_test_[a-f0-9]{32}$/,
    "Unsafe test database name",
  );
}

// 4. Financial assessment fixture

async function createAssessment() {
  assertTestDatabase();

  return FinancialAssessmentModel.create({
    ...createMockAssessmentBody(),

    applicationId: APPLICATION_ID,

    income: {
      employmentType: "SALARIED",
      grossMonthlyIncome: 90000,
      netMonthlyIncome: 80000,
      otherMonthlyIncome: 0,
      employmentDurationMonths: 60,
    },

    expenses: {
      householdExpenses: 10000,
      rent: 10000,
      utilityExpenses: 2000,
      educationExpenses: 1000,
      medicalExpenses: 1000,
      otherExpenses: 1000,
    },

    assets: {
      bankBalance: 500000,
      fixedDeposits: 500000,
      investments: 500000,
      propertyValue: 0,
      vehicleValue: 0,
      otherAssets: 0,
    },

    liabilities: {
      existingLoans: [],
      creditCardOutstanding: 0,
      creditCardMonthlyPayment: 0,
      otherLiabilities: 0,
      otherMonthlyDebtPayments: 0,
    },

    proposedEMI: 10000,

    metrics: {
      totalMonthlyIncome: 80000,
      totalMonthlyExpenses: 25000,
      totalExistingEMI: 0,
      totalMonthlyDebtPayments: 0,
      totalMonthlyObligations: 10000,
      disposableIncome: 55000,
      foir: 12.5,
      dti: 0,
      savingsRatio: 68.75,
      totalAssets: 1500000,
      totalLiabilities: 0,
      netWorth: 1500000,
    },

    status: "COMPLETED",
    flags: [],
    assessedBy: ANALYST_ID,
    assessedAt: new Date(),
  });
}

// 5. Eligibility fixture

async function createEligibility(
  financialAssessmentId: Types.ObjectId,
) {
  assertTestDatabase();

  return EligibilityModel.create({
    applicationId: new Types.ObjectId(APPLICATION_ID),

    financialAssessmentId,

    applicant: {
      employmentDurationMonths: 60,
    },

    loan: {
      loanType: "PERSONAL",
      requestedAmount: 600000,
      annualInterestRate: 0,
      tenureMonths: 60,
    },

    financials: {
      totalMonthlyIncome: 80000,
      totalMonthlyExpenses: 25000,
      totalMonthlyDebtPayments: 0,
    },

policy: {
  minLoanAmount: 50000,
  maxLoanAmount: 2000000,
  minTenureMonths: 12,
  maxTenureMonths: 60,
},

    status: "ELIGIBLE",

metrics: {
  totalMonthlyIncome: 80000,
  totalMonthlyExpenses: 25000,
  existingMonthlyDebt: 0,
  disposableIncome: 55000,
  currentFOIR: 0,
  projectedFOIR: 12.5,
  maxEMIByDisposableIncome: 55000,
  maxEligibleEMI: 55000,
  requestedEMI: 10000,
  maxAffordableLoanAmount: 3300000,
  maxEligibleLoanAmount: 2000000,
  recommendedLoanAmount: 600000,
  residualIncomeAfterEMI: 45000,
  totalRepaymentAmount: 600000,
  totalInterestPayable: 0,
},

    reasons: [],
    calculatedBy: new Types.ObjectId(ANALYST_ID),
    calculatedAt: new Date(),
  });
}

// 6. Prepare underwriting records

async function prepareRecords() {
  const assessment = await createAssessment();

  const eligibility = await createEligibility(
    assessment._id,
  );

  const risk = await createOrUpdateRisk(
    { applicationId: APPLICATION_ID },
    ANALYST_ID,
    {
      getApplicationById: async (applicationId) => ({
        applicationId,
      }),
    },
  );

  return { assessment, eligibility, risk };
}

// 7. Approval helpers

const updateApprovalDecision = (
  approvalId: string,
  input: Parameters<typeof executeApprovalDecision>[1],
  decidedBy: string,
) =>
  executeApprovalDecision(
    approvalId,
    input,
    decidedBy,
    dependencies,
  );

const initiateApproval = (
  providers: ApprovalDependencies = dependencies,
) =>
  createApproval(
    { applicationId: APPLICATION_ID },
    ANALYST_ID,
    providers,
  );

async function prepareApproval() {
  await prepareRecords();

  return initiateApproval();
}

async function prepareReview(
  reviewerId = APPROVER_ID,
) {
  const approval = await prepareApproval();

  return startApprovalReview(
    approval._id.toString(),
    reviewerId,
    dependencies,
    "Underwriting records reviewed",
  );
}
const expectServiceError = (
  code: string,
  statusCode: number,
) => (error: unknown): boolean =>
  error instanceof ApprovalServiceError &&
  error.code === code &&
  error.statusCode === statusCode;

// 8. Database integration test suite

describe(
  "Approval Workflow - Database Integration",
  { concurrency: false },
  () => {
    before(async () => {
      await mongoose.connect(TEST_MONGO_URI, {
        dbName: TEST_DB_NAME,
        serverSelectionTimeoutMS: 5000,
      });

      assertTestDatabase();

      await Promise.all([
        FinancialAssessmentModel.init(),
        EligibilityModel.init(),
        RiskModel.init(),
        ApprovalModel.init(),
      ]);
    });

    beforeEach(async () => {
      assertTestDatabase();

      await Promise.all([
        ApprovalModel.deleteMany({}).exec(),
        RiskModel.deleteMany({}).exec(),
        EligibilityModel.deleteMany({}).exec(),
        FinancialAssessmentModel.deleteMany({}).exec(),
      ]);
    });

    after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          assertTestDatabase();

          await mongoose.connection.dropDatabase();
        }
      } finally {
        await mongoose.disconnect();
      }
    });

    // Test 1: Create and persist approval

    it("creates and persists an approval", async () => {
      const { assessment, eligibility, risk } =
        await prepareRecords();

      const approval = await initiateApproval();

      assert.equal(
        approval.status,
        ApprovalStatus.PENDING,
      );

      assert.equal(
        approval.applicationId.toString(),
        APPLICATION_ID,
      );

      assert.equal(
        approval.assessmentId.toString(),
        assessment._id.toString(),
      );

      assert.equal(
        approval.eligibilityId.toString(),
        eligibility._id.toString(),
      );

      assert.equal(
        approval.riskId.toString(),
        risk.id,
      );

      assert.equal(
        approval.initiatedBy.toString(),
        ANALYST_ID,
      );

      const stored = await ApprovalModel.findById(
        approval._id,
      ).exec();

      assert.ok(stored);
      assert.equal(stored.status, ApprovalStatus.PENDING);
    });

    // Test 2: Retrieve by approval ID

    it("retrieves approval by record ID", async () => {
      const approval = await prepareApproval();

      const result = await getApprovalById(
        approval._id.toString(),
      );

      assert.equal(
        result._id.toString(),
        approval._id.toString(),
      );
    });

    // Test 3: Retrieve by application ID

    it("retrieves approval by application ID", async () => {
      const approval = await prepareApproval();

      const result = await getApprovalByApplicationId(
        APPLICATION_ID,
      );

      assert.equal(
        result._id.toString(),
        approval._id.toString(),
      );
    });

    // Test 4: Duplicate protection

    it("prevents duplicate approval records", async () => {
      await prepareApproval();

      await assert.rejects(
        () => initiateApproval(),

        expectServiceError(
          "APPROVAL_ALREADY_EXISTS",
          409,
        ),
      );

      assert.equal(
        await ApprovalModel.countDocuments({}),
        1,
      );
    });

    // Test 5: Start review

    it("moves pending approval to under review", async () => {
      const approval = await prepareReview();

      assert.equal(
        approval.status,
        ApprovalStatus.UNDER_REVIEW,
      );

      assert.equal(
        approval.assignedTo?.toString(),
        APPROVER_ID,
      );

      assert.equal(approval.history.length, 1);

      assert.equal(
        approval.history[0]?.previousStatus,
        ApprovalStatus.PENDING,
      );

      assert.equal(
        approval.history[0]?.newStatus,
        ApprovalStatus.UNDER_REVIEW,
      );
    });

    // Test 6: Unclassified risk approval protection

it("prevents approval of unclassified risk applications", async () => {
  const approval = await prepareReview();

  await assert.rejects(
    () =>
      updateApprovalDecision(
        approval._id.toString(),
        {
          decision: ApprovalStatus.APPROVED,
          remarks: "Approval requested",
        },
        APPROVER_ID,
      ),
    expectServiceError(
      "RISK_APPROVAL_BLOCKED",
      409,
    ),
  );

  const stored = await getApprovalById(
    approval._id.toString(),
  );

  assert.equal(
    stored.status,
    ApprovalStatus.UNDER_REVIEW,
  );

  assert.equal(stored.decidedAt, undefined);
});

    // Test 7: Reject application

    it("rejects an application with remarks", async () => {
      const approval = await prepareReview();

      const result = await updateApprovalDecision(
        approval._id.toString(),
        {
          decision: ApprovalStatus.REJECTED,
          remarks: "Loan policy requirements not satisfied",
        },
        APPROVER_ID,
      );

      assert.equal(
        result.status,
        ApprovalStatus.REJECTED,
      );

      assert.equal(
        result.remarks,
        "Loan policy requirements not satisfied",
      );
    });

    // Test 8: Place on hold

    it("places an application on hold", async () => {
      const approval = await prepareReview();

      const result = await updateApprovalDecision(
        approval._id.toString(),
        {
          decision: ApprovalStatus.ON_HOLD,
          remarks: "Additional documents required",
        },
        APPROVER_ID,
      );

      assert.equal(
        result.status,
        ApprovalStatus.ON_HOLD,
      );
    });

    // Test 9: Resume review

    it("resumes an on-hold approval", async () => {
      const approval = await prepareReview();

      await updateApprovalDecision(
        approval._id.toString(),
        {
          decision: ApprovalStatus.ON_HOLD,
          remarks: "Additional verification required",
        },
        APPROVER_ID,
      );

      const result = await startApprovalReview(
        approval._id.toString(),
        APPROVER_ID,
        dependencies,
        "Verification completed",
      );

      assert.equal(
        result.status,
        ApprovalStatus.UNDER_REVIEW,
      );

      assert.equal(result.history.length, 3);
    });

    // Test 10: Invalid transition

    it("prevents direct approval from pending status", async () => {
      const approval = await prepareApproval();

      await assert.rejects(() =>
        updateApprovalDecision(
          approval._id.toString(),
          { decision: ApprovalStatus.APPROVED },
          APPROVER_ID,
        ),
      );

      const stored = await getApprovalById(
        approval._id.toString(),
      );

      assert.equal(
        stored.status,
        ApprovalStatus.PENDING,
      );
    });

// Test 11: Self-approval protection

it("prevents initiators from approving their own applications", async () => {
  const approval = await prepareReview();

  await assert.rejects(
    () =>
      updateApprovalDecision(
        approval._id.toString(),
        { decision: ApprovalStatus.APPROVED },
        ANALYST_ID,
      ),
    {
      code: "SELF_REVIEW_NOT_ALLOWED",
      statusCode: 403,
    },
  );

  const stored = await getApprovalById(
    approval._id.toString(),
  );

  assert.equal(
    stored.status,
    ApprovalStatus.UNDER_REVIEW,
  );
});

    // Test 12: Assigned approver protection

    it("prevents decisions by unassigned users", async () => {
      const approval = await prepareReview();

      await assert.rejects(() =>
        updateApprovalDecision(
          approval._id.toString(),
          { decision: ApprovalStatus.APPROVED },
          OTHER_USER_ID,
        ),
      );

      const stored = await getApprovalById(
        approval._id.toString(),
      );

      assert.equal(
        stored.status,
        ApprovalStatus.UNDER_REVIEW,
      );
    });

    // Test 13: Final status protection

it("prevents reopening approved applications", async () => {
  const approval = await prepareReview();

  // Simulate an existing approved record in the test database.
  assertTestDatabase();

  await ApprovalModel.updateOne(
    { _id: approval._id },
    {
      $set: {
        status: ApprovalStatus.APPROVED,
        decidedBy: APPROVER_ID,
        decidedAt: new Date(),
      },
    },
  ).exec();

  await assert.rejects(
    () =>
      startApprovalReview(
        approval._id.toString(),
        APPROVER_ID,
        dependencies,
      ),
    expectServiceError(
      "INVALID_TRANSITION",
      409,
    ),
  );

  const stored = await getApprovalById(
    approval._id.toString(),
  );

  assert.equal(
    stored.status,
    ApprovalStatus.APPROVED,
  );
});

    // Test 14: Missing application

    it("rejects nonexistent loan applications", async () => {
      await assert.rejects(
        () =>
          initiateApproval({
            getApplicationById: async () => null,
          }),

        expectServiceError(
          "APPLICATION_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 15: Missing financial assessment

    it("rejects missing financial assessment", async () => {
      await prepareRecords();

      await FinancialAssessmentModel.deleteMany({}).exec();

      await assert.rejects(() => initiateApproval());

      assert.equal(
        await ApprovalModel.countDocuments({}),
        0,
      );
    });

    // Test 16: Missing eligibility

    it("rejects missing eligibility calculation", async () => {
      await prepareRecords();

      await EligibilityModel.deleteMany({}).exec();

      await assert.rejects(() => initiateApproval());

      assert.equal(
        await ApprovalModel.countDocuments({}),
        0,
      );
    });

    // Test 17: Missing risk evaluation

    it("rejects missing risk evaluation", async () => {
      await prepareRecords();

      await RiskModel.deleteMany({}).exec();

      await assert.rejects(() => initiateApproval());

      assert.equal(
        await ApprovalModel.countDocuments({}),
        0,
      );
    });

    // Test 18: Incomplete assessment

    it("rejects incomplete financial assessment", async () => {
      const { assessment } = await prepareRecords();

      await FinancialAssessmentModel.updateOne(
        { _id: assessment._id },
        { $set: { status: "REQUIRES_REVIEW" } },
      ).exec();

      await assert.rejects(
        () => initiateApproval(),

        expectServiceError(
          "ASSESSMENT_NOT_READY",
          409,
        ),
      );
    });

    // Test 19: Stale eligibility

    it("rejects outdated eligibility calculations", async () => {
      const { assessment, eligibility } =
        await prepareRecords();

      await FinancialAssessmentModel.updateOne(
        { _id: assessment._id },

        {
          $set: {
            updatedAt: new Date(
              eligibility.calculatedAt.getTime() + 1000,
            ),
          },
        },

        { timestamps: false },
      ).exec();

      await assert.rejects(
        () => initiateApproval(),

        expectServiceError(
          "STALE_ELIGIBILITY",
          409,
        ),
      );
    });

    // Test 20: Stale risk

    it("rejects outdated risk evaluations", async () => {
      const { eligibility, risk } =
        await prepareRecords();

      await EligibilityModel.updateOne(
        { _id: eligibility._id },

        {
          $set: {
            updatedAt: new Date(
              new Date(risk.evaluatedAt).getTime() + 1000,
            ),
          },
        },

        { timestamps: false },
      ).exec();

      await assert.rejects(
        () => initiateApproval(),

        expectServiceError(
          "STALE_RISK",
          409,
        ),
      );
    });

    // Test 21: Manual review protection

it("prevents approval when risk requires manual review", async () => {
  const approval = await prepareReview();

  const risk = await RiskModel.findById(
    approval.riskId,
  ).exec();

  assert.ok(risk);

  assert.equal(risk.riskGrade, RiskGrade.UNCLASSIFIED);
  assert.equal(risk.recommendation, "MANUAL_REVIEW");

  await assert.rejects(
    () =>
      updateApprovalDecision(
        approval._id.toString(),
        { decision: ApprovalStatus.APPROVED },
        APPROVER_ID,
      ),
    expectServiceError("RISK_APPROVAL_BLOCKED", 409),
  );

  const stored = await getApprovalById(
    approval._id.toString(),
  );

  assert.equal(stored.status, ApprovalStatus.UNDER_REVIEW);
});

    // Test 22: Approval history persistence

it("persists approval history correctly", async () => {
  const approval = await prepareReview();

  await updateApprovalDecision(
    approval._id.toString(),
    {
      decision: ApprovalStatus.ON_HOLD,
      remarks: "Additional verification required",
    },
    APPROVER_ID,
  );

  const stored = await getApprovalById(
    approval._id.toString(),
  );

  assert.equal(stored.history.length, 2);

  assert.equal(
    stored.history[1]?.previousStatus,
    ApprovalStatus.UNDER_REVIEW,
  );

  assert.equal(
    stored.history[1]?.newStatus,
    ApprovalStatus.ON_HOLD,
  );

  assert.equal(
    stored.history[1]?.performedBy.toString(),
    APPROVER_ID,
  );

  assert.equal(
    stored.history[1]?.remarks,
    "Additional verification required",
  );
});

    // Test 23: Pagination

    it("retrieves paginated approval records", async () => {
      const approval = await prepareApproval();

      const result = await getAllApprovals({
        page: 1,
        limit: 10,
      });

      assert.equal(result.data.length, 1);

      assert.equal(
        result.data[0]?._id.toString(),
        approval._id.toString(),
      );

      assert.deepEqual(result.pagination, {
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      });
    });

    // Test 24: Status filtering

    it("filters approval records by status", async () => {
      await prepareApproval();

      const pending = await getAllApprovals({
        page: 1,
        limit: 10,
        status: ApprovalStatus.PENDING,
      });

      const approved = await getAllApprovals({
        page: 1,
        limit: 10,
        status: ApprovalStatus.APPROVED,
      });

      assert.equal(pending.data.length, 1);
      assert.equal(approved.data.length, 0);
    });

    // Test 25: Missing approval record

    it("rejects nonexistent approval records", async () => {
      await assert.rejects(
        () =>
          getApprovalById(
            new Types.ObjectId().toHexString(),
          ),

        expectServiceError(
          "APPROVAL_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 26: Unconfirmed sanction terms protection

it("rejects sanction letters when lending terms are unconfirmed", async () => {
  const approval = await prepareReview();

  assertTestDatabase();

  // Simulate an existing approved record.
  await ApprovalModel.updateOne(
    { _id: approval._id },
    {
      $set: {
        status: ApprovalStatus.APPROVED,
        decidedBy: APPROVER_ID,
        decidedAt: new Date(),
      },
    },
  ).exec();

  await assert.rejects(
    () => generateSanctionLetter(APPLICATION_ID),

    expectServiceError(
      "SANCTION_TERMS_UNCONFIRMED",
      409,
    ),
  );
});

// Test 27: Sanction letter before approval

it("rejects sanction letters before loan approval", async () => {
  await prepareReview();

  await assert.rejects(
    () => generateSanctionLetter(APPLICATION_ID),
    expectServiceError("LOAN_NOT_APPROVED", 409),
  );
});

// Test 28: Outdated sanction letter protection

it("rejects sanction letters after eligibility changes", async () => {
  const approval = await prepareReview();

  assertTestDatabase();

  const decidedAt = new Date();

  await ApprovalModel.updateOne(
    { _id: approval._id },
    {
      $set: {
        status: ApprovalStatus.APPROVED,
        decidedBy: APPROVER_ID,
        decidedAt,
      },
    },
  ).exec();

  await EligibilityModel.updateOne(
    { _id: approval.eligibilityId },
    {
      $set: {
        updatedAt: new Date(
          decidedAt.getTime() + 1000,
        ),
      },
    },
    { timestamps: false },
  ).exec();

  await assert.rejects(
    () => generateSanctionLetter(APPLICATION_ID),
    expectServiceError("STALE_ELIGIBILITY", 409),
  );
});
  },
);
