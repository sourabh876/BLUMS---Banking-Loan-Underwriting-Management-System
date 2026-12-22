import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { STAFF_NAV } from "./StaffDashboardView.js";
import { adminController } from "../../controllers/admin.controller.js";
import type { AuditLogItem } from "../../models/underwriting.model.js";

export default function AuditLogsView() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminController
      .listAuditLogs({ limit: 50 })
      .then((res) => setLogs(res ?? []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="System Audit Logs" navItems={STAFF_NAV}>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          Immutable Audit Trail
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading audit logs...</p>
        ) : logs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No audit records found.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">Action</th>
                  <th className="py-3 pr-4">Performed By</th>
                  <th className="py-3 pr-4">Target</th>
                  <th className="py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">
                      {log.action}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {log.performedBy?.email ?? "System"}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {log.targetType} ({log.targetId})
                    </td>
                    <td className="py-3 text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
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
