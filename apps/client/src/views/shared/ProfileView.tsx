import { useState, type FormEvent } from "react";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { useAuth } from "../../context/AuthContext.js";
import { isStaffRole } from "../../models/auth.model.js";
import { CUSTOMER_NAV } from "../customer/CustomerDashboardView.js";
import { STAFF_NAV } from "../staff/StaffDashboardView.js";
import { authController } from "../../controllers/auth.controller.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function ProfileView() {
  const { user, refreshUser } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const navItems = isStaffRole(user?.role) ? STAFF_NAV : CUSTOMER_NAV;

  const handleUpdateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await authController.updateProfile({ firstName, lastName });
      await refreshUser();
      setMessage("Profile updated.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Update failed.");
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await authController.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Password changed successfully.");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Password change failed."
      );
    }
  };

  return (
    <DashboardLayout title="Account & Security" navItems={navItems}>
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

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleUpdateProfile}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Profile Details</h2>
          <p className="text-xs text-slate-500">
            Email: <strong>{user?.email}</strong> • Role:{" "}
            <strong>{user?.role}</strong>
          </p>
          <input
            type="text"
            placeholder="First Name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Last Name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Save Profile
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Change Password</h2>
          <input
            type="password"
            required
            placeholder="Current Password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New Password (min 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Update Password
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
