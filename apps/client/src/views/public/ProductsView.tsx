import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../components/Navbar.js";
import { Footer } from "../../components/Footer.js";
import { useAuth } from "../../context/AuthContext.js";
import { loanProductController } from "../../controllers/loan-product.controller.js";
import {
  PUBLIC_PRODUCT_SHOWCASE,
  type LoanProduct,
} from "../../models/loan-product.model.js";
import { isStaffRole } from "../../models/auth.model.js";

export default function ProductsView() {
  const { user } = useAuth();
  const [liveProducts, setLiveProducts] = useState<LoanProduct[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    loanProductController
      .list({ status: "ACTIVE", limit: 20 })
      .then((res) => setLiveProducts(res.products ?? []))
      .catch(() => setLiveProducts([]))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-slate-900 p-8 text-white">
          <h1 className="text-3xl font-bold">BLUMS Loan Products</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Compare interest rates, eligible amounts, and tenures. Log in as a
            customer to view live active products and submit your application.
          </p>
        </div>

        {user && (
          <section className="mt-10">
            <h2 className="text-xl font-bold text-slate-900">
              Live Active Products from Server
            </h2>
            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Loading products...</p>
            ) : liveProducts.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No active products configured yet.
              </p>
            ) : (
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {liveProducts.map((p) => (
                  <div
                    key={p._id}
                    className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                        {p.category}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {p.code}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-slate-900">
                      {p.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {p.description || "Standard regulated loan facility."}
                    </p>
                    <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <p>
                        Amount: <strong>₹{p.minAmount.toLocaleString("en-IN")}</strong> –{" "}
                        <strong>₹{p.maxAmount.toLocaleString("en-IN")}</strong>
                      </p>
                      <p>
                        Tenure: <strong>{p.minTenureMonths}</strong> –{" "}
                        <strong>{p.maxTenureMonths} months</strong>
                      </p>
                      <p>
                        Interest: <strong>{p.minInterestRate}%</strong> –{" "}
                        <strong>{p.maxInterestRate}% ({p.interestType})</strong>
                      </p>
                    </div>
                    {!isStaffRole(user.role) && (
                      <Link
                        to={`/customer/apply?productId=${p._id}`}
                        className="mt-4 block rounded-lg bg-emerald-600 py-2 text-center text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Apply for This Product
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="mt-12">
          <h2 className="text-xl font-bold text-slate-900">
            Standard Product Tiers
          </h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            {PUBLIC_PRODUCT_SHOWCASE.map((item) => (
              <div
                key={item.category}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  {item.category}
                </span>
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{item.summary}</p>
                <p className="mt-3 text-xs text-slate-500">
                  Rate: {item.rate} • Range: {item.amountRange} • Tenure:{" "}
                  {item.tenure}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
