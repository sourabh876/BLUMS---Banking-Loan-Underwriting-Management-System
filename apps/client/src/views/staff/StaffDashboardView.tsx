import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout, type NavItem } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { loanApplicationController } from "../../controllers/loan-application.controller.js";
import type { LoanApplication } from "../../models/loan-application.model.js";

export const STAFF_NAV: NavItem[] = [
  { to: "/dashboard", label: "Applications Queue", end: true },
  { to: "/dashboard/products", label: "Loan Products" },
  { to: "/dashboard/users", label: "Users & Staff" },
  { to: "/dashboard/audit-logs", label: "Audit Logs" },
  { to: "/profile", label: "My Profile" },
];

export default function StaffDashboardView() {
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    loanApplicationController
      .list({ limit: 50, ...(statusFilter ? { status: statusFilter } : {}) })
      .then((res) => setApplications(res.applications ?? []))
      .catch(() => setApplications([]))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  return (
    <DashboardLayout title="Staff & Underwriting Dashboard" navItems={STAFF_NAV}>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Loan Applications Queue
            </h2>
            <p className="text-xs text-slate-500">
              Select any submitted application to verify documents, run Part B
              underwriting, and approve.
            </p>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            {[
              "SUBMITTED",
              "UNDER_REVIEW",
              "MORE_INFO_REQUIRED",
              "APPROVED",
              "REJECTED",
            ].map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-slate-500">Loading queue...</p>
        ) : applications.length === 0 ? (
          <p className="mt-6 text-sm text-slate-500">
            No loan applications found.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">App #</th>
                  <th className="py-3 pr-4">Applicant</th>
                  <th className="py-3 pr-4">Product</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((app) => {
                  const applicant =
                    typeof app.applicantId === "object"
                      ? `${app.applicantId.firstName} ${app.applicantId.lastName}`
                      : app.applicantId;
                  return (
                    <tr key={app._id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{applicant}</td>
                      <td className="py-3 pr-4 text-slate-700">
                        {app.productSnapshot?.name ?? "—"}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        ₹{app.requestedAmount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          to={`/dashboard/applications/${app._id}`}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                        >
                          Underwrite →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
