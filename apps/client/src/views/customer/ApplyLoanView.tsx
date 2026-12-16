import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { CUSTOMER_NAV } from "./CustomerDashboardView.js";
import { loanProductController } from "../../controllers/loan-product.controller.js";
import { loanApplicationController } from "../../controllers/loan-application.controller.js";
import type { LoanProduct } from "../../models/loan-product.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function ApplyLoanView() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [loanProductId, setLoanProductId] = useState(
    searchParams.get("productId") ?? ""
  );
  const [requestedAmount, setRequestedAmount] = useState(100000);
  const [loanTenureMonths, setLoanTenureMonths] = useState(24);
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loanProductController
      .list({ status: "ACTIVE", limit: 50 })
      .then((res) => {
        const list = res.products ?? [];
        setProducts(list);
        if (!loanProductId && list[0]) {
          setLoanProductId(list[0]._id);
        }
      })
      .catch(() => setProducts([]));
  }, [loanProductId]);

  const selectedProduct = products.find((p) => p._id === loanProductId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const app = await loanApplicationController.create({
        loanProductId,
        requestedAmount,
        loanTenureMonths,
        purpose,
      });
      navigate(`/customer/applications/${app._id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not create draft."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Apply for a Loan" navItems={CUSTOMER_NAV}>
      <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-lg font-bold text-slate-900">
          Step 1: Create Loan Application Draft
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose an active loan product. You can upload supporting documents and
          submit on the next screen.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Loan Product
            </label>
            <select
              required
              value={loanProductId}
              onChange={(e) => setLoanProductId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
            >
              <option value="">Select an active loan product</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.category} • {p.minInterestRate}%–{p.maxInterestRate}%)
                </option>
              ))}
            </select>
            {selectedProduct && (
              <p className="mt-1.5 text-xs text-slate-500">
                Allowed: ₹{selectedProduct.minAmount.toLocaleString("en-IN")} – ₹
                {selectedProduct.maxAmount.toLocaleString("en-IN")} | Tenure:{" "}
                {selectedProduct.minTenureMonths} –{" "}
                {selectedProduct.maxTenureMonths} months
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Requested Amount (₹)
              </label>
              <input
                type="number"
                required
                min={1}
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Tenure (Months)
              </label>
              <input
                type="number"
                required
                min={1}
                value={loanTenureMonths}
                onChange={(e) => setLoanTenureMonths(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Loan Purpose (min 10 characters)
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Describe how you plan to use the loan funds..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !loanProductId}
            className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Creating Draft..." : "Save Draft & Continue to Documents"}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
