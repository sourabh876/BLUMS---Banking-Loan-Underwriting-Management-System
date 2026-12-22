import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../components/Navbar.js";
import { Footer } from "../../components/Footer.js";
import { PUBLIC_PRODUCT_SHOWCASE } from "../../models/loan-product.model.js";
import { useAuth } from "../../context/AuthContext.js";
import { isStaffRole } from "../../models/auth.model.js";

export default function HomeView() {
  const { user } = useAuth();
  const [amount, setAmount] = useState(500000);
  const [rate, setRate] = useState(10.5);
  const [months, setMonths] = useState(36);

  const estimatedEmi = useMemo(() => {
    const monthlyRate = rate / 12 / 100;
    if (monthlyRate === 0) return Math.round(amount / months);
    const factor = Math.pow(1 + monthlyRate, months);
    return Math.round((amount * monthlyRate * factor) / (factor - 1));
  }, [amount, rate, months]);

  const applyTarget = user
    ? isStaffRole(user.role)
      ? "/dashboard"
      : "/customer/apply"
    : "/register";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1">
        {/* Hero — 40% Deep Navy + 50% Crisp Surface + 10% Emerald CTA */}
        <section className="bg-slate-900 text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
            <div>
              <span className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-300">
                ENTERPRISE BANKING LOAN PLATFORM
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
                Smart, Transparent Loans Backed by Precision Underwriting
              </h1>
              <p className="mt-4 max-w-xl text-base text-slate-300 sm:text-lg">
                Explore flexible personal, home, business, and vehicle loans.
                Apply online in minutes, upload documents securely, and track
                every underwriting milestone in real time.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to={applyTarget}
                  className="rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-emerald-500"
                >
                  {user ? "Open My Portal" : "Register & Apply Now"}
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Customer &amp; Staff Login
                </Link>
              </div>
              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-slate-800 pt-6 text-sm">
                <div>
                  <p className="text-2xl font-bold text-emerald-400">7.9%+</p>
                  <p className="text-slate-400">Starting p.a.</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">100%</p>
                  <p className="text-slate-400">Digital KYC</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">2-Step</p>
                  <p className="text-slate-400">Audit Control</p>
                </div>
              </div>
            </div>

            {/* Interactive EMI Calculator Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl sm:p-8">
              <h2 className="text-lg font-bold text-slate-900">
                Instant Loan EMI Estimator
              </h2>
              <p className="text-xs text-slate-500">
                Preview your monthly installment before applying
              </p>

              <div className="mt-6 space-y-5">
                <div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Loan Amount</span>
                    <span className="font-bold text-slate-900">
                      ₹{amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25000}
                    max={5000000}
                    step={25000}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="mt-2 w-full accent-emerald-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Interest Rate (p.a.)</span>
                    <span className="font-bold text-slate-900">{rate}%</span>
                  </div>
                  <input
                    type="range"
                    min={7}
                    max={20}
                    step={0.5}
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    className="mt-2 w-full accent-emerald-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Tenure</span>
                    <span className="font-bold text-slate-900">
                      {months} Months
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={120}
                    step={6}
                    value={months}
                    onChange={(e) => setMonths(Number(e.target.value))}
                    className="mt-2 w-full accent-emerald-600"
                  />
                </div>

                <div className="rounded-xl bg-slate-900 p-4 text-white">
                  <p className="text-xs uppercase tracking-wider text-slate-400">
                    Estimated Monthly EMI
                  </p>
                  <p className="mt-1 text-3xl font-extrabold text-emerald-400">
                    ₹{estimatedEmi.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Products Showcase */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                Banking Loan Products
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Tailored credit solutions with clear terms and zero hidden fees.
              </p>
            </div>
            <Link
              to="/products"
              className="text-sm font-semibold text-emerald-600 hover:underline"
            >
              View all product details →
            </Link>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PUBLIC_PRODUCT_SHOWCASE.map((item) => (
              <article
                key={item.category}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-emerald-500/50 hover:shadow-md"
              >
                <div>
                  <span className="inline-block rounded bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                    {item.category}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">{item.summary}</p>
                </div>

                <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Interest</span>
                    <span className="font-semibold text-slate-900">{item.rate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Amount</span>
                    <span className="font-semibold text-slate-900">{item.amountRange}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tenure</span>
                    <span className="font-semibold text-slate-900">{item.tenure}</span>
                  </div>
                  <Link
                    to={applyTarget}
                    className="mt-4 block rounded-lg bg-slate-900 py-2 text-center text-xs font-semibold text-white transition hover:bg-emerald-600"
                  >
                    Apply Now
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* How BLUMS Works */}
        <section className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
              End-to-End Digital Loan Workflow
            </h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: "01",
                  title: "Register & Verify",
                  desc: "Create your customer account and verify your email with a secure 6-digit OTP.",
                },
                {
                  step: "02",
                  title: "Apply & Upload Docs",
                  desc: "Select an active loan product, set amount & tenure, and upload KYC/income PDFs.",
                },
                {
                  step: "03",
                  title: "Underwriting Engine",
                  desc: "Our analysts run financial assessment, FOIR eligibility, and risk scorecard checks.",
                },
                {
                  step: "04",
                  title: "Two-Step Approval",
                  desc: "Dual-reviewer approval governance and instant downloadable PDF/CSV reports.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-6"
                >
                  <span className="text-2xl font-extrabold text-emerald-600">
                    {s.step}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-slate-900">
                    {s.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
