import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { CUSTOMER_NAV } from "./CustomerDashboardView.js";
import {
  documentController,
  loanApplicationController,
} from "../../controllers/loan-application.controller.js";
import type {
  DocumentType,
  LoanApplication,
  LoanDocument,
} from "../../models/loan-application.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

const DOC_TYPES: DocumentType[] = [
  "IDENTITY_PROOF",
  "ADDRESS_PROOF",
  "INCOME_PROOF",
  "BANK_STATEMENT",
  "EMPLOYMENT_PROOF",
  "OTHER",
];

export default function CustomerApplicationDetailView() {
  const { applicationId = "" } = useParams();
  const [application, setApplication] = useState<LoanApplication | null>(null);
  const [documents, setDocuments] = useState<LoanDocument[]>([]);
  const [docType, setDocType] = useState<DocumentType>("IDENTITY_PROOF");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [app, docs] = await Promise.all([
        loanApplicationController.getById(applicationId),
        documentController.listByApplication(applicationId),
      ]);
      setApplication(app);
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load application.");
    }
  }, [applicationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await documentController.upload(applicationId, file, docType);
      setMessage("Document uploaded successfully.");
      setFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitApplication = async () => {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await loanApplicationController.submit(applicationId);
      setMessage("Loan application submitted for review!");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Submit failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (doc: LoanDocument) => {
    const blob = await documentController.download(doc._id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout title="Application Details" navItems={CUSTOMER_NAV}>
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
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {application.applicationNumber}
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  {application.productSnapshot?.name ?? "Loan Application"}
                </h2>
              </div>
              <StatusBadge status={application.status} />
            </div>

            <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Requested Amount</span>
                <p className="font-bold text-slate-900">
                  ₹{application.requestedAmount.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Tenure</span>
                <p className="font-bold text-slate-900">
                  {application.loanTenureMonths} months
                </p>
              </div>
              <div>
                <span className="text-slate-500">Purpose</span>
                <p className="font-medium text-slate-800">{application.purpose}</p>
              </div>
            </div>

            {application.status === "DRAFT" && (
              <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSubmitApplication}
                  className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Submit Application for Underwriting
                </button>
              </div>
            )}
          </div>

          {/* Upload & List Documents */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Supporting Documents
            </h3>

            {["DRAFT", "SUBMITTED", "MORE_INFO_REQUIRED"].includes(
              application.status
            ) && (
              <form
                onSubmit={handleUpload}
                className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3"
              >
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
                <button
                  type="submit"
                  disabled={busy || !file}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Upload Document
                </button>
              </form>
            )}

            <div className="mt-4 space-y-2">
              {documents.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No documents uploaded yet.
                </p>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {doc.documentType.replaceAll("_", " ")} — {doc.fileName}
                      </p>
                      {doc.rejectionReason && (
                        <p className="text-xs text-rose-600">
                          Rejection reason: {doc.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={doc.verificationStatus} />
                      <button
                        type="button"
                        onClick={() => handleDownload(doc)}
                        className="text-xs font-semibold text-slate-700 hover:underline"
                      >
                        Download
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
