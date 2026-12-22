import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { STAFF_NAV } from "./StaffDashboardView.js";
import {
  documentController,
  loanApplicationController,
} from "../../controllers/loan-application.controller.js";
import { underwritingController } from "../../controllers/underwriting.controller.js";
import type {
  LoanApplication,
  LoanDocument,
} from "../../models/loan-application.model.js";
import type {
  ApprovalRecord,
  EligibilityRecord,
  FinancialAssessmentRecord,
  RiskRecord,
} from "../../models/underwriting.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function UnderwritingView() {
  const { applicationId = "" } = useParams();
  const [application, setApplication] = useState<LoanApplication | null>(null);
  const [documents, setDocuments] = useState<LoanDocument[]>([]);
  const [assessment, setAssessment] =
    useState<FinancialAssessmentRecord | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityRecord | null>(
    null
  );
  const [risk, setRisk] = useState<RiskRecord | null>(null);
  const [approval, setApproval] = useState<ApprovalRecord | null>(null);

  // Assessment form fields
  const [grossIncome, setGrossIncome] = useState(75000);
  const [netIncome, setNetIncome] = useState(60000);
  const [expenses, setExpenses] = useState(20000);
  const [existingEmi, setExistingEmi] = useState(10000);
  const [proposedEmi, setProposedEmi] = useState(15000);
  const [remarks, setRemarks] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [app, docs] = await Promise.all([
        loanApplicationController.getById(applicationId),
        documentController.listByApplication(applicationId),
      ]);
      setApplication(app);
      setDocuments(docs);

      const [a, el, rk, ap] = await Promise.allSettled([
        underwritingController.getAssessment(applicationId),
        underwritingController.getLatestEligibility(applicationId),
        underwritingController.getRiskByApplication(applicationId),
        underwritingController.getApprovalByApplication(applicationId),
      ]);

      if (a.status === "fulfilled") setAssessment(a.value);
      if (el.status === "fulfilled") setEligibility(el.value);
      if (rk.status === "fulfilled") setRisk(rk.value);
      if (ap.status === "fulfilled") setApproval(ap.value);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not load details."
      );
    }
  }, [applicationId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setError("");
    setMessage("");
    try {
      await fn();
      setMessage(successText);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Action failed.");
    }
  };

  const handleSaveAssessment = async (e: FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await underwritingController.saveAssessment(applicationId, {
        income: {
          employmentType: "SALARIED",
          grossMonthlyIncome: grossIncome,
          netMonthlyIncome: netIncome,
          otherMonthlyIncome: 0,
          declaredMonthlyIncome: netIncome,
          employmentDurationMonths: 36,
        },
        expenses: {
          householdExpenses: expenses,
          rent: 0,
          utilityExpenses: 0,
          educationExpenses: 0,
          medicalExpenses: 0,
          otherExpenses: 0,
        },
        assets: {
          bankBalance: 100000,
          fixedDeposits: 50000,
          investments: 0,
          propertyValue: 0,
          vehicleValue: 0,
          otherAssets: 0,
        },
        liabilities: {
          existingLoans:
            existingEmi > 0
              ? [
                  {
                    loanType: "PERSONAL",
                    lenderName: "Existing Lender",
                    outstandingAmount: existingEmi * 12,
                    monthlyEMI: existingEmi,
                    remainingTenureMonths: 12,
                  },
                ]
              : [],
          creditCardOutstanding: 0,
          creditCardMonthlyPayment: 0,
          otherLiabilities: 0,
          otherMonthlyDebtPayments: 0,
        },
        proposedEMI: proposedEmi,
      });
    }, "Financial assessment saved.");
  };

  const handleExportReport = async (format: "JSON" | "CSV" | "PDF") => {
    setError("");
    try {
      const report = await underwritingController.generateReport(
        "APPROVAL",
        applicationId
      );
      const blob = await underwritingController.exportReport(report._id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `blums-report-${applicationId}.${format.toLowerCase()}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Export failed.");
    }
  };

  return (
    <DashboardLayout title="Underwriting & Approval Workspace" navItems={STAFF_NAV}>
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {application && (
        <div className="space-y-6">
          {/* Application Header */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {application.applicationNumber}
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  {application.productSnapshot?.name ?? "Loan Application"} — ₹
                  {application.requestedAmount.toLocaleString("en-IN")} (
                  {application.loanTenureMonths} mos)
                </h2>
              </div>
              <StatusBadge status={application.status} />
            </div>
          </div>

          {/* 1. Document Verification */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              1. Document Verification
            </h3>
            <div className="mt-3 space-y-2">
              {documents.length === 0 ? (
                <p className="text-sm text-slate-500">No documents uploaded.</p>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <span className="font-semibold">
                        {doc.documentType.replaceAll("_", " ")}
                      </span>{" "}
                      — {doc.fileName}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={doc.verificationStatus} />
                      {doc.verificationStatus === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                async () => {
                                  await documentController.verify(
                                    doc._id,
                                    "Verified by staff"
                                  );
                                },
                                "Document verified."
                              )
                            }
                            className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                async () => {
                                  await documentController.reject(
                                    doc._id,
                                    "Document unclear or invalid"
                                  );
                                },
                                "Document rejected."
                              )
                            }
                            className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 2. Financial Assessment + 3. Eligibility & Risk */}
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveAssessment}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h3 className="text-base font-bold text-slate-900">
                2. Financial Assessment
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label>
                  Gross Monthly Income (₹)
                  <input
                    type="number"
                    value={grossIncome}
                    onChange={(e) => setGrossIncome(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label>
                  Net Monthly Income (₹)
                  <input
                    type="number"
                    value={netIncome}
                    onChange={(e) => setNetIncome(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label>
                  Monthly Expenses (₹)
                  <input
                    type="number"
                    value={expenses}
                    onChange={(e) => setExpenses(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label>
                  Existing Monthly EMI (₹)
                  <input
                    type="number"
                    value={existingEmi}
                    onChange={(e) => setExistingEmi(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="col-span-2">
                  Proposed EMI (₹)
                  <input
                    type="number"
                    value={proposedEmi}
                    onChange={(e) => setProposedEmi(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Save Financial Assessment
              </button>
              {assessment?.metrics && (
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  Disposable Income:{" "}
                  <strong>
                    ₹{(assessment.metrics.disposableIncome ?? 0).toLocaleString("en-IN")}
                  </strong>{" "}
                  • DTI: <strong>{assessment.metrics.dti ?? 0}%</strong>
                </div>
              )}
            </form>

            {/* 3. Eligibility & Risk */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                3. Eligibility &amp; Risk Evaluation
              </h3>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await underwritingController.calculateEligibility(
                        applicationId
                      );
                    }, "Eligibility calculated.")
                  }
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Calculate Eligibility
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await underwritingController.calculateRisk(applicationId);
                    }, "Risk evaluated.")
                  }
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Calculate Risk
                </button>
              </div>

              {eligibility && (
                <div className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Eligibility Result</span>
                    <StatusBadge status={eligibility.status} />
                  </div>
                  {eligibility.metrics?.requestedEMI !== undefined && (
                    <p className="mt-1 text-slate-600">
                      EMI: ₹{eligibility.metrics.requestedEMI.toLocaleString("en-IN")} •
                      FOIR: {eligibility.metrics.projectedFOIR ?? "—"}%
                    </p>
                  )}
                </div>
              )}

              {risk && (
                <div className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Risk Grade</span>
                    <StatusBadge status={risk.riskGrade} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    Manual Review Required:{" "}
                    <strong>{risk.requiresManualReview ? "Yes" : "No"}</strong>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 4. Approval Workflow & Reports */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  4. Two-Step Approval &amp; Reports
                </h3>
                <p className="text-xs text-slate-500">
                  Note: The admin who initiates approval cannot review/approve
                  their own initiation (use a second admin account).
                </p>
              </div>
              {approval && <StatusBadge status={approval.status} />}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!approval && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await underwritingController.initiateApproval(
                        applicationId
                      );
                    }, "Approval initiated.")
                  }
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Initiate Approval
                </button>
              )}

              {approval &&
                (approval.status === "PENDING" ||
                  approval.status === "ON_HOLD") && (
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await underwritingController.startReview(
                          approval._id,
                          remarks || "Review started"
                        );
                      }, "Review started.")
                    }
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Start / Resume Review
                  </button>
                )}

              {approval && approval.status === "UNDER_REVIEW" && (
                <>
                  <input
                    type="text"
                    placeholder="Decision remarks (required for Reject/Hold)"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await underwritingController.submitDecision(
                          approval._id,
                          "APPROVED",
                          remarks || "Approved"
                        );
                      }, "Loan Approved!")
                    }
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve Loan
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await underwritingController.submitDecision(
                          approval._id,
                          "ON_HOLD",
                          remarks || "Placed on hold for verification"
                        );
                      }, "Placed on hold.")
                    }
                    className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Hold
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await underwritingController.submitDecision(
                          approval._id,
                          "REJECTED",
                          remarks || "Did not meet underwriting policy"
                        );
                      }, "Loan Rejected.")
                    }
                    className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Reject
                  </button>
                </>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <span className="self-center text-xs font-semibold text-slate-600">
                Export Approval Report:
              </span>
              {(["PDF", "CSV", "JSON"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleExportReport(fmt)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Download {fmt}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
