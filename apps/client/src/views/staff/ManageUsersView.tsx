import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { STAFF_NAV } from "./StaffDashboardView.js";
import { adminController } from "../../controllers/admin.controller.js";
import type { AuthUser } from "../../models/auth.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function ManageUsersView() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "LOAN_OFFICER" | "UNDERWRITER" | "APPROVER">("ADMIN");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadUsers = useCallback(async () => {
    try {
      const list = await adminController.listUsers();
      setUsers(list ?? []);
    } catch {
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await adminController.createStaffUser({
        firstName,
        lastName,
        email,
        password,
        role,
      });
      setMessage("Staff user created.");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to create user.");
    }
  };

  const handleToggleStatus = async (u: AuthUser) => {
    const id = u._id ?? u.id;
    const next = u.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await adminController.updateUserStatus(id, next, "Admin status update");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Status update failed.");
    }
  };

  return (
    <DashboardLayout title="Users & Staff Management" navItems={STAFF_NAV}>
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

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreateStaff}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Create Staff Account</h2>
          <input
            type="text"
            required
            placeholder="First Name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Last Name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Staff Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Temporary Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "ADMIN" | "LOAN_OFFICER" | "UNDERWRITER" | "APPROVER")
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ADMIN">ADMIN</option>
            <option value="LOAN_OFFICER">LOAN_OFFICER</option>
            <option value="UNDERWRITER">UNDERWRITER</option>
            <option value="APPROVER">APPROVER</option>
          </select>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Create Staff User
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">
            Directory ({users.length})
          </h2>
          <div className="mt-4 space-y-2">
            {users.map((u) => {
              const id = u._id ?? u.id;
              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {u.firstName} {u.lastName}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        ({u.email})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">{u.role}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={u.status} />
                    {u.role !== "SUPER_ADMIN" && u.status !== "ARCHIVED" && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {u.status === "ACTIVE" ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
