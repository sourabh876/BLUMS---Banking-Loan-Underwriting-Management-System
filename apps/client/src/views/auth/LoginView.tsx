import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Navbar } from "../../components/Navbar.js";
import { useAuth } from "../../context/AuthContext.js";
import { isStaffRole } from "../../models/auth.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

type LoginMode = "customer" | "staff";

export default function LoginView() {
  const [searchParams] = useSearchParams();
  const initialMode: LoginMode =
    searchParams.get("mode") === "staff" ? "staff" : "customer";

  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, logout } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const user = await login({ email, password });
      const staff = isStaffRole(user.role);

      if (mode === "customer" && staff) {
        await logout();
        setError(
          "This is a staff account. Please sign in using the Staff / Users Dashboard tab."
        );
        return;
      }

      if (mode === "staff" && !staff) {
        await logout();
        setError(
          "Customer accounts must sign in using the Customer Login tab."
        );
        return;
      }

      navigate(staff ? "/dashboard" : "/customer");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to sign in."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">
          {/* Left 40% Navy Info Panel — switches content by login mode */}
          <div className="flex flex-col justify-between bg-slate-900 p-8 text-white sm:p-10">
            <div>
              <span className="inline-block rounded-full bg-emerald-600/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                {mode === "customer"
                  ? "CUSTOMER PORTAL"
                  : "INTERNAL USERS & STAFF PORTAL"}
              </span>

              <h1 className="mt-4 text-2xl font-bold sm:text-3xl">
                {mode === "customer"
                  ? "Customer Loan Account"
                  : "BLUMS Staff & Underwriting Dashboard"}
              </h1>

              <p className="mt-3 text-sm text-slate-300">
                {mode === "customer"
                  ? "Sign in to browse active banking loan products, apply for financing, upload KYC/income documents, and track real-time approval decisions."
                  : "Restricted workspace for internal banking staff to manage loan products, verify documents, run financial/eligibility/risk underwriting, and approve loans."}
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-slate-300">
                {mode === "customer" ? (
                  <>
                    <li>• Role: <strong className="text-white">CUSTOMER</strong></li>
                    <li>• Apply for Personal, Home, Business &amp; Vehicle Loans</li>
                    <li>• Secure PDF/Image Document Upload &amp; Status Tracking</li>
                    <li>• Instant Notifications on Document &amp; Loan Decisions</li>
                  </>
                ) : (
                  <>
                    <li>• <strong className="text-white">SUPER_ADMIN / ADMIN:</strong> Products, Users, Underwriting, Reports &amp; Audit Logs</li>
                    <li>• <strong className="text-white">LOAN_OFFICER:</strong> Initial Application &amp; Document Review</li>
                    <li>• <strong className="text-white">UNDERWRITER / APPROVER:</strong> Risk &amp; Two-Step Approval Controls</li>
                  </>
                )}
              </ul>
            </div>

            <p className="mt-8 border-t border-slate-800 pt-4 text-xs text-slate-400">
              Protected by HTTP-only JWT cookies &amp; automatic session refresh.
            </p>
          </div>

          {/* Right Form Panel */}
          <div className="p-8 sm:p-10">
            {/* Dual Login Switcher */}
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("customer");
                  setError("");
                }}
                className={`rounded-lg py-2.5 transition ${
                  mode === "customer"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("staff");
                  setError("");
                }}
                className={`rounded-lg py-2.5 transition ${
                  mode === "staff"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Staff Dashboard Login
              </button>
            </div>

            <h2 className="mt-6 text-xl font-bold text-slate-900">
              {mode === "customer"
                ? "Sign in to Customer Portal"
                : "Sign in to Staff Dashboard"}
            </h2>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    mode === "customer"
                      ? "alice@example.com"
                      : "admin@blums.example"
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <Link
                  to="/forgot-password"
                  className="font-medium text-emerald-600 hover:underline"
                >
                  Forgot password?
                </Link>
                {mode === "customer" && (
                  <Link
                    to="/verify-email"
                    className="font-medium text-slate-600 hover:underline"
                  >
                    Verify email OTP
                  </Link>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting
                  ? "Signing in..."
                  : mode === "customer"
                    ? "Sign In as Customer"
                    : "Sign In to Staff Dashboard"}
              </button>
            </form>

            {mode === "customer" && (
              <p className="mt-6 text-center text-sm text-slate-600">
                New to BLUMS?{" "}
                <Link
                  to="/register"
                  className="font-semibold text-emerald-600 hover:underline"
                >
                  Create a customer account
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
