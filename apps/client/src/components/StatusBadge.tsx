const COLOR_MAP: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800 border-emerald-200",
  APPROVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  VERIFIED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  ELIGIBLE: "bg-emerald-100 text-emerald-800 border-emerald-200",
  LOW: "bg-emerald-100 text-emerald-800 border-emerald-200",
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  SUBMITTED: "bg-slate-900 text-white border-slate-900",
  UNDER_REVIEW: "bg-slate-800 text-white border-slate-800",
  ON_HOLD: "bg-amber-100 text-amber-800 border-amber-200",
  MORE_INFO_REQUIRED: "bg-amber-100 text-amber-800 border-amber-200",
  REJECTED: "bg-rose-100 text-rose-800 border-rose-200",
  INACTIVE: "bg-slate-200 text-slate-700 border-slate-300",
  ARCHIVED: "bg-slate-200 text-slate-600 border-slate-300",
};

export const StatusBadge = ({ status }: { status: string }) => {
  const classes =
    COLOR_MAP[status] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
};
