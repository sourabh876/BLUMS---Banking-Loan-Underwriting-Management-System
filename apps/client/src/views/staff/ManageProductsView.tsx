import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DashboardLayout } from "../../components/DashboardLayout.js";
import { StatusBadge } from "../../components/StatusBadge.js";
import { STAFF_NAV } from "./StaffDashboardView.js";
import { loanProductController } from "../../controllers/loan-product.controller.js";
import type {
  InterestType,
  LoanCategory,
  LoanProduct,
  ProcessingFeeType,
} from "../../models/loan-product.model.js";
import { ApiClientError } from "../../controllers/api.client.js";

export default function ManageProductsView() {
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState<LoanCategory>("PERSONAL");
  const [description, setDescription] = useState("");
  const [minAmount, setMinAmount] = useState(10000);
  const [maxAmount, setMaxAmount] = useState(500000);
  const [minTenureMonths, setMinTenureMonths] = useState(6);
  const [maxTenureMonths, setMaxTenureMonths] = useState(60);
  const [interestType, setInterestType] = useState<InterestType>("FIXED");
  const [minInterestRate, setMinInterestRate] = useState(8);
  const [maxInterestRate, setMaxInterestRate] = useState(14);
  const [processingFeeType, setProcessingFeeType] =
    useState<ProcessingFeeType>("PERCENTAGE");
  const [processingFeeValue, setProcessingFeeValue] = useState(2);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadProducts = useCallback(async () => {
    try {
      const res = await loanProductController.list({ limit: 50 });
      setProducts(res.products ?? []);
    } catch {
      setProducts([]);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await loanProductController.create({
        name,
        code,
        category,
        description,
        minAmount,
        maxAmount,
        minTenureMonths,
        maxTenureMonths,
        interestType,
        minInterestRate,
        maxInterestRate,
        processingFeeType,
        processingFeeValue,
      });
      setMessage("Loan product created as DRAFT.");
      setName("");
      setCode("");
      await loadProducts();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Create failed.");
    }
  };

  const handleStatusChange = async (
    id: string,
    status: "ACTIVE" | "INACTIVE"
  ) => {
    setError("");
    try {
      await loanProductController.updateStatus(id, status);
      await loadProducts();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Update failed.");
    }
  };

  const handleArchive = async (id: string) => {
    setError("");
    try {
      await loanProductController.archive(id);
      await loadProducts();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Archive failed.");
    }
  };

  return (
    <DashboardLayout title="Manage Loan Products" navItems={STAFF_NAV}>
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
        {/* Create Product Form */}
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">
            Create Loan Product
          </h2>
          <input
            type="text"
            required
            placeholder="Product Name (e.g. Personal Flex)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Code (PFL-001)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as LoanCategory)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {["PERSONAL", "HOME", "VEHICLE", "BUSINESS", "EDUCATION", "GOLD"].map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                )
              )}
            </select>
          </div>
          <input
            type="text"
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label>
              Min Amount
              <input
                type="number"
                value={minAmount}
                onChange={(e) => setMinAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label>
              Max Amount
              <input
                type="number"
                value={maxAmount}
                onChange={(e) => setMaxAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label>
              Min Tenure (m)
              <input
                type="number"
                value={minTenureMonths}
                onChange={(e) => setMinTenureMonths(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label>
              Max Tenure (m)
              <input
                type="number"
                value={maxTenureMonths}
                onChange={(e) => setMaxTenureMonths(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label>
              Min Rate (%)
              <input
                type="number"
                step="0.1"
                value={minInterestRate}
                onChange={(e) => setMinInterestRate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label>
              Max Rate (%)
              <input
                type="number"
                step="0.1"
                value={maxInterestRate}
                onChange={(e) => setMaxInterestRate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <select
              value={interestType}
              onChange={(e) => setInterestType(e.target.value as InterestType)}
              className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
            >
              <option value="FIXED">FIXED</option>
              <option value="FLOATING">FLOATING</option>
            </select>
            <select
              value={processingFeeType}
              onChange={(e) =>
                setProcessingFeeType(e.target.value as ProcessingFeeType)
              }
              className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
            >
              <option value="PERCENTAGE">PERCENTAGE</option>
              <option value="FIXED">FIXED</option>
            </select>
            <input
              type="number"
              step="0.1"
              value={processingFeeValue}
              onChange={(e) => setProcessingFeeValue(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Create Product
          </button>
        </form>

        {/* Product List */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">
            Existing Loan Products ({products.length})
          </h2>
          <div className="mt-4 space-y-3">
            {products.map((p) => (
              <div
                key={p._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{p.name}</span>
                    <span className="font-mono text-xs text-slate-500">
                      {p.code}
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {p.category} • ₹{p.minAmount.toLocaleString("en-IN")}–₹
                    {p.maxAmount.toLocaleString("en-IN")} • {p.minInterestRate}%–
                    {p.maxInterestRate}%
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.status !== "ACTIVE" && p.status !== "ARCHIVED" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(p._id, "ACTIVE")}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Activate
                    </button>
                  )}
                  {p.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(p._id, "INACTIVE")}
                      className="rounded border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Deactivate
                    </button>
                  )}
                  {p.status !== "ARCHIVED" && (
                    <button
                      type="button"
                      onClick={() => handleArchive(p._id)}
                      className="rounded border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
