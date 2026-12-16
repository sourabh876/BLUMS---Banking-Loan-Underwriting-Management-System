import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../components/Navbar.js";
import { authController } from "../../controllers/auth.controller.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function ForgotPasswordView() {
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await authController.forgotPassword(email);
      setMessage("If that account exists, a reset OTP has been sent.");
      setStep("reset");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Request failed.");
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await authController.resetPassword(email, otp, newPassword);
      setMessage("Password reset successfully. You can now sign in.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Reset failed.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
          <h1 className="text-2xl font-bold text-slate-900">Reset Password</h1>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}
          {message && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              {message}
            </div>
          )}

          {step === "request" ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Send Reset OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">OTP</label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Confirm Password Reset
              </button>
            </form>
          )}

          <p className="mt-4 text-center text-xs">
            <Link to="/login" className="font-semibold text-slate-700 hover:underline">
              Back to Login
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
