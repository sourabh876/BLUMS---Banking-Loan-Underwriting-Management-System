/**
 * BLUMS - Risk Evaluation Database Integration Tests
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
  RiskGrade,
  type RiskPolicy,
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
  getRiskById,
  getRiskByApplicationId,
  getAllRiskEvaluations,
  riskExists,
  RiskServiceError,
  type RiskDependencies,
} from "../../src/modules/risk/risk.service.js";

import {
  createMockAssessmentBody,
} from "../fixtures/mock-assessment.js";

// 1. Test configuration

const TEST_MONGO_URI = "mongodb://127.0.0.1:27017";

const TEST_DB_NAME =
  `blums_test_${randomUUID().replace(/-/g, "")}`;

const APPLICATION_ID = new Types.ObjectId().toHexString();
const ANALYST_ID = new Types.ObjectId().toHexString();

// 2. Test risk policy

const riskPolicy: RiskPolicy = {
  minCreditScore: 650,
  maxFOIR: 50,
  minEmploymentDurationMonths: 12,
  minResidualIncome: 10000,
  lowRiskMinScore: 75,
  mediumRiskMinScore: 50,
};

// 3. Simulated trusted dependencies

const dependencies: RiskDependencies = {
  getApplicationById: async (applicationId) => ({
    applicationId,
    creditScore: 850,
  }),

  getRiskPolicy: async () => riskPolicy,
};

// 4. Database safety guard

const assertTestDatabase = (): void => {
  assert.equal(
    mongoose.connection.name,
    TEST_DB_NAME,
  );

  assert.match(
    TEST_DB_NAME,
    /^blums_test_[a-f0-9]{32}$/,
    "Unsafe test database name",
  );
};

// 5. Create financial assessment fixture

const createAssessment = async () => {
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
};

// 6. Create eligibility fixture

const createEligibility = async (
  financialAssessmentId: Types.ObjectId,
) => {
  assertTestDatabase();

  return EligibilityModel.create({
    applicationId: new Types.ObjectId(APPLICATION_ID),

    financialAssessmentId,

    applicant: {
      age: 30,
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
      minMonthlyIncome: 25000,
      maxFOIR: 50,
      minLoanAmount: 50000,
      maxLoanAmount: 2000000,
      minTenureMonths: 12,
      maxTenureMonths: 60,
      minAge: 21,
      maxAgeAtMaturity: 65,
      minEmploymentDurationMonths: 12,
      minResidualIncome: 10000,
    },

    status: "ELIGIBLE",

    metrics: {
      totalMonthlyIncome: 80000,
      totalMonthlyExpenses: 25000,
      existingMonthlyDebt: 0,
      disposableIncome: 55000,
      currentFOIR: 0,
      projectedFOIR: 12.5,
      maxEMIByFOIR: 40000,
      maxEMIByDisposableIncome: 45000,
      maxEligibleEMI: 40000,
      requestedEMI: 10000,
      maxAffordableLoanAmount: 2400000,
      maxEligibleLoanAmount: 2000000,
      recommendedLoanAmount: 600000,
      residualIncomeAfterEMI: 45000,
      totalRepaymentAmount: 600000,
      totalInterestPayable: 0,
      ageAtLoanMaturity: 35,
    },

    reasons: [],

    calculatedBy: new Types.ObjectId(ANALYST_ID),
    calculatedAt: new Date(),
  });
};

// 7. Prepare upstream records

const prepareRecords = async () => {
  const assessment = await createAssessment();

  const eligibility = await createEligibility(
    assessment._id,
  );

  return { assessment, eligibility };
};

// 8. Calculate risk helper

const calculateRisk = (
  providers: RiskDependencies = dependencies,
) =>
  createOrUpdateRisk(
    { applicationId: APPLICATION_ID },
    ANALYST_ID,
    providers,
  );

// 9. Service error assertion helper

const expectServiceError = (
  code: string,
  statusCode: number,
) => {
  return (error: unknown): boolean =>
    error instanceof RiskServiceError &&
    error.code === code &&
    error.statusCode === statusCode;
};

// 10. Database integration test suite

describe(
  "Risk Evaluation - Database Integration",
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
      ]);
    });

    beforeEach(async () => {
      assertTestDatabase();

      await Promise.all([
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

    // Test 1: Create and persist risk

    it("creates and persists a risk evaluation", async () => {
      const { assessment, eligibility } =
        await prepareRecords();

      const result = await calculateRisk();

      assert.equal(
        result.applicationId,
        APPLICATION_ID,
      );

      assert.equal(
        result.financialAssessmentId,
        assessment._id.toString(),
      );

      assert.equal(
        result.eligibilityId,
        eligibility._id.toString(),
      );

      assert.equal(result.evaluatedBy, ANALYST_ID);

      const record = await RiskModel.findOne({
        applicationId: APPLICATION_ID,
      }).exec();

      assert.ok(record);

      assert.equal(
        record._id.toString(),
        result.id,
      );
    });

    // Test 2: Verify calculated risk score

    it("stores correctly calculated risk scores", async () => {
      await prepareRecords();

      const result = await calculateRisk();

      assert.deepEqual(result.scoreBreakdown, {
        creditScore: 32.08,
        foirScore: 18.75,
        employmentScore: 15,
        repaymentCapacityScore: 15,
        netWorthScore: 10,
        totalScore: 90.83,
      });

      assert.equal(result.riskGrade, RiskGrade.LOW);

      assert.equal(
        result.recommendation,
        "RECOMMEND_APPROVAL",
      );

      const record = await RiskModel.findById(
        result.id,
      ).exec();

      assert.ok(record);

      assert.equal(
        record.scoreBreakdown.totalScore,
        90.83,
      );
    });

    // Test 3: Retrieve risk by ID

    it("retrieves risk evaluation by record ID", async () => {
      await prepareRecords();

      const created = await calculateRisk();

      const retrieved = await getRiskById(
        created.id,
      );

      assert.equal(retrieved.id, created.id);

      assert.equal(
        retrieved.riskGrade,
        created.riskGrade,
      );
    });

    // Test 4: Retrieve risk by application ID

    it("retrieves risk evaluation by application ID", async () => {
      await prepareRecords();

      const created = await calculateRisk();

      const retrieved =
        await getRiskByApplicationId(
          APPLICATION_ID,
        );

      assert.equal(retrieved.id, created.id);
    });

    // Test 5: Update without duplicates

    it("updates risk evaluation without duplicates", async () => {
      await prepareRecords();

      const created = await calculateRisk();

      const updated = await calculateRisk({
        ...dependencies,

        getApplicationById: async (applicationId) => ({
          applicationId,
          creditScore: 500,
        }),
      });

      assert.equal(updated.id, created.id);

      assert.equal(
        updated.applicant.creditScore,
        500,
      );

      assert.equal(updated.riskGrade, RiskGrade.HIGH);

      assert.equal(
        updated.recommendation,
        "RECOMMEND_REJECTION",
      );

      const count = await RiskModel.countDocuments({
        applicationId: APPLICATION_ID,
      }).exec();

      assert.equal(count, 1);
    });

    // Test 6: Missing assessment

    it("rejects missing financial assessment", async () => {
      await createEligibility(new Types.ObjectId());

      await assert.rejects(
        () => calculateRisk(),

        expectServiceError(
          "ASSESSMENT_NOT_FOUND",
          404,
        ),
      );

      assert.equal(
        await RiskModel.countDocuments({}),
        0,
      );
    });

    // Test 7: Incomplete assessment

    it("rejects incomplete financial assessment", async () => {
      const assessment = await createAssessment();

      assessment.status = "REQUIRES_REVIEW";

      await assessment.save();

      await createEligibility(assessment._id);

      await assert.rejects(
        () => calculateRisk(),

        expectServiceError(
          "ASSESSMENT_NOT_READY",
          409,
        ),
      );
    });

    // Test 8: Missing eligibility

    it("rejects missing eligibility calculation", async () => {
      await createAssessment();

      await assert.rejects(
        () => calculateRisk(),

        expectServiceError(
          "ELIGIBILITY_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 9: Outdated eligibility

    it("rejects outdated eligibility calculations", async () => {
      const { assessment, eligibility } =
        await prepareRecords();

      const futureUpdate = new Date(
        eligibility.calculatedAt.getTime() + 1000,
      );

      await FinancialAssessmentModel.updateOne(
        { _id: assessment._id },

        {
          $set: {
            updatedAt: futureUpdate,
          },
        },

        { timestamps: false },
      ).exec();

      await assert.rejects(
        () => calculateRisk(),

        expectServiceError(
          "STALE_ELIGIBILITY",
          409,
        ),
      );
    });

    // Test 10: Mismatched assessment reference

    it("rejects eligibility linked to another assessment", async () => {
      await createAssessment();

      await createEligibility(
        new Types.ObjectId(),
      );

      await assert.rejects(
        () => calculateRisk(),

        expectServiceError(
          "STALE_ELIGIBILITY",
          409,
        ),
      );
    });

    // Test 11: Missing risk policy

    it("rejects missing risk policy", async () => {
      await prepareRecords();

      await assert.rejects(
        () =>
          calculateRisk({
            ...dependencies,

            getRiskPolicy: async () => null,
          }),

        expectServiceError(
          "POLICY_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 12: Missing loan application

    it("rejects missing loan application", async () => {
      await prepareRecords();

      await assert.rejects(
        () =>
          calculateRisk({
            ...dependencies,

            getApplicationById: async () => null,
          }),

        expectServiceError(
          "APPLICATION_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 13: Pagination

    it("retrieves paginated risk evaluations", async () => {
      await prepareRecords();

      const created = await calculateRisk();

      const result = await getAllRiskEvaluations({
        page: 1,
        limit: 10,
      });

      assert.equal(result.data.length, 1);

      assert.equal(
        result.data[0]?.id,
        created.id,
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

    // Test 14: Missing risk record

    it("rejects nonexistent risk records", async () => {
      await assert.rejects(
        () =>
          getRiskById(
            new Types.ObjectId().toHexString(),
          ),

        expectServiceError(
          "RISK_NOT_FOUND",
          404,
        ),
      );
    });

    // Test 15: Risk existence

    it("correctly checks risk record existence", async () => {
      assert.equal(
        await riskExists(APPLICATION_ID),
        false,
      );

      await prepareRecords();

      await calculateRisk();

      assert.equal(
        await riskExists(APPLICATION_ID),
        true,
      );
    });

    // Test 16: Invalid trusted data

    it("rejects invalid trusted credit score data", async () => {
      await prepareRecords();

      await assert.rejects(
        () =>
          calculateRisk({
            ...dependencies,

            getApplicationById: async (applicationId) => ({
              applicationId,
              creditScore: 999,
            }),
          }),

        expectServiceError(
          "INVALID_RISK_DATA",
          422,
        ),
      );

      assert.equal(
        await RiskModel.countDocuments({}),
        0,
      );
    });
  },
);