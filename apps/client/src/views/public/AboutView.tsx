import { Navbar } from "../../components/Navbar.js";
import { Footer } from "../../components/Footer.js";

export default function AboutView() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-slate-900 p-8 text-white sm:p-12">
          <h1 className="text-3xl font-bold sm:text-4xl">
            About BLUMS Financial Systems
          </h1>
          <p className="mt-4 max-w-3xl text-slate-300">
            BLUMS (Banking Loan Underwriting &amp; Management System) is built
            for transparent lending, disciplined credit risk evaluation, and
            verifiable regulatory compliance.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {[
            {
              title: "Financial Assessment",
              body: "Structured income, expense, asset, and liability capture with automated disposable income and net-worth metrics.",
            },
            {
              title: "FOIR & Risk Scorecard",
              body: "Automated EMI affordability and Fixed Obligation to Income Ratio checks paired with deterministic risk flags.",
            },
            {
              title: "Governance & Audit",
              body: "Two-person approval enforcement prevents self-approval, backed by immutable audit logs and PDF/CSV reports.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-lg font-bold text-slate-900">{card.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{card.body}</p>
            </div>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
