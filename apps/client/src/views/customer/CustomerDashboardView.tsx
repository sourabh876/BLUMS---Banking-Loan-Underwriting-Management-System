import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout, type NavItem } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { loanApplicationController } from "../../controllers/loan-application.controller.js";
import type { LoanApplication } from "../../models/loan-application.model.js";

export const CUSTOMER_NAV: NavItem[] = [
  { to: "/customer", label: "Overview", end: true },
  { to: "/customer/apply", label: "Apply for a Loan" },
  { to: "/products", label: "Browse Products" },
  { to: "/profile", label: "My Profile" },
];

export default function CustomerDashboardView() {
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loanApplicationController
      .list({ limit: 50 })
      .then((res) => setApplications(res.applications ?? []))
      .catch(() => setApplications([]))
      .finally(() => setLoading(false));
  }, []);

  const counts = {
    total: applications.length,
    drafts: applications.filter((a) => a.status === "DRAFT").length,
    approved: applications.filter((a) => a.status === "APPROVED").length,
    inProgress: applications.filter(
      (a) => !["DRAFT", "APPROVED", "REJECTED", "CANCELLED"].includes(a.status)
    ).length,
  };

  return (
    <DashboardLayout title="Customer Loan Portal" navItems={CUSTOMER_NAV}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Applications", value: counts.total },
          { label: "Drafts", value: counts.drafts },
          { label: "In Underwriting", value: counts.inProgress },
          { label: "Approved Loans", value: counts.approved },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">My Loan Applications</h2>
          <Link
            to="/customer/apply"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            + New Loan Application
          </Link>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-slate-500">Loading applications...</p>
        ) : applications.length === 0 ? (
          <div className="mt-6 rounded-lg bg-slate-50 p-8 text-center">
            <p className="text-sm text-slate-600">
              You haven&apos;t started any loan applications yet.
            </p>
            <Link
              to="/customer/apply"
              className="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Browse Products &amp; Apply
            </Link>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">Application #</th>
                  <th className="py-3 pr-4">Product</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Tenure</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((app) => (
                  <tr key={app._id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">
                      {app.applicationNumber}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {app.productSnapshot?.name ?? "Loan Product"}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      ₹{app.requestedAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {app.loanTenureMonths} mos
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        to={`/customer/applications/${app._id}`}
                        className="font-semibold text-emerald-600 hover:underline"
                      >
                        Manage →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
