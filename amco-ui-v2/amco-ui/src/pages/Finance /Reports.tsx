import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  listPurchaseRequisitions,
  type PurchaseRequisition,
  type PRStage,
  getEstimatedTotal,
  getActualTotal,
} from "../../lib/prs";

const TEAL = "#357482";
const ACCENT = "#60a5fa";

const financeRelevantStages: PRStage[] = [
  "FinanceBudget",
  "FinanceAdminReview",
  "FinanceOfficer",
  "FinancePayment",
  "InventoryManager",
  "ApprovedDone",
  "Rejected",
  "QualityAssurance",
  "GRN_Inventory",
];

const toISODate = (value: Date) => value.toISOString().slice(0, 10);
const todayIso = toISODate(new Date());

const financeRoles = new Set(["FinanceBudget", "FinancePayment"]);

const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
  const escape = (value: string | number) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const text = [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))].join(
    "\n",
  );
  const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export default function FinanceReports() {
  const [prs, setPrs] = useState<PurchaseRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [from, setFrom] = useState<string>(toISODate(new Date(new Date().setMonth(new Date().getMonth() - 6))));
  const [to, setTo] = useState<string>(todayIso);
  const [stageFilter, setStageFilter] = useState<"" | PRStage>("");
  const [minValue, setMinValue] = useState<string>("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listPurchaseRequisitions();
      setPrs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load finance reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const min = Number(minValue);
    return prs.filter((pr) => {
      const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
      if (from && date < from) return false;
      if (to && date > to) return false;
      if (stageFilter && pr.stage !== stageFilter) return false;
      if (Number.isFinite(min) && min > 0 && getEstimatedTotal(pr) < min) return false;
      return true;
    });
  }, [prs, from, to, stageFilter, minValue]);

  const valueByStage = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((pr) => {
      const key = financeRelevantStages.includes(pr.stage) ? pr.stage : "PreFinance";
      map.set(key, (map.get(key) ?? 0) + getEstimatedTotal(pr));
    });
    return Array.from(map.entries()).map(([stage, value]) => ({ stage, value }));
  }, [filtered]);

  const approvalsTimeline = useMemo(() => {
    const map = new Map<string, { date: string; Approvals: number; Value: number }>();
    filtered.forEach((pr) => {
      pr.approvals?.forEach((approval) => {
        if (!financeRoles.has(approval.role)) return;
        const date = approval.createdAt.slice(0, 10);
        const entry = map.get(date) ?? { date, Approvals: 0, Value: 0 };
        entry.Approvals += 1;
        entry.Value += getEstimatedTotal(pr);
        map.set(date, entry);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filtered]);

  const totals = useMemo(() => {
    const estimated = filtered.reduce((sum, pr) => sum + getEstimatedTotal(pr), 0);
    const actual = filtered.reduce((sum, pr) => sum + (getActualTotal(pr) ?? 0), 0);
    const count = filtered.length;
    const outstanding = filtered
      .filter((pr) =>
        pr.stage === "FinanceBudget" ||
        pr.stage === "FinanceAdminReview" ||
        pr.stage === "FinancePayment",
      )
      .reduce((sum, pr) => sum + getEstimatedTotal(pr), 0);
    return { estimated, actual, count, outstanding };
  }, [filtered]);

  const exportCsv = () => {
    const headers = ["PR Date", "Ref No", "Stage", "Est T.Price (ETB)", "Actual T.Price (ETB)", "Purpose"];
    const rows = filtered.map((pr) => [
      (pr.prDate ?? pr.createdAt).slice(0, 10),
      pr.refNo,
      pr.stage,
      getEstimatedTotal(pr).toFixed(2),
      (getActualTotal(pr) ?? 0).toFixed(2),
      pr.purpose ?? "",
    ]);
    downloadCsv(`finance-pr-report-${from}-to-${to}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Finance Reports</h1>
          <p className="text-sm text-slate-500">
            Focus on requisitions around the finance steps. Use filters to review pending approvals
            or analyse historic approval activity.
          </p>
        </div>
        <button
          onClick={exportCsv}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
        >
          Export CSV
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-5">
        <FilterGroup label="From">
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          />
        </FilterGroup>
        <FilterGroup label="To">
          <input
            type="date"
            value={to}
            min={from}
            max={todayIso}
            onChange={(e) => setTo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          />
        </FilterGroup>
        <FilterGroup label="Stage">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as PRStage | "")}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All</option>
            {financeRelevantStages.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
        </FilterGroup>
        <FilterGroup label="Min estimated value (ETB)">
          <input
            type="number"
            min={0}
            value={minValue}
            onChange={(e) => setMinValue(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          />
        </FilterGroup>
        <FilterGroup label="Records loaded">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
            {filtered.length} / {prs.length}
          </div>
        </FilterGroup>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          Loading finance reports…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <SummaryCard title="Records" value={filtered.length} />
            <SummaryCard title="Est T.Price (ETB)" value={totals.estimated.toFixed(2)} highlight />
            <SummaryCard title="Actual T.Price (ETB)" value={totals.actual.toFixed(2)} tone="success" />
            <SummaryCard title="Finance queue value (ETB)" value={totals.outstanding.toFixed(2)} tone="warn" />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Value by finance stage">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={valueByStage}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="stage" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => value.toLocaleString("en-ET")} />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Finance approvals">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={approvalsTimeline}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip />
                    <Legend />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="Approvals"
                      stroke={ACCENT}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="Value"
                      stroke={TEAL}
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-700">Purchase requisitions</h2>
              <span className="text-xs text-slate-500">
                Showing {filtered.length} of {prs.length} records
              </span>
            </header>
            <div className="max-h-[55vh] overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Ref No</th>
                    <th className="px-4 py-3 text-left">Stage</th>
                    <th className="px-4 py-3 text-right">Est T.Price (ETB)</th>
                    <th className="px-4 py-3 text-right">Actual T.Price (ETB)</th>
                    <th className="px-4 py-3 text-left">Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((pr) => {
                    const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
                    const estimated = getEstimatedTotal(pr);
                    const actual = getActualTotal(pr) ?? 0;
                    return (
                      <tr key={pr.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3">{date}</td>
                        <td className="px-4 py-3">{pr.refNo}</td>
                        <td className="px-4 py-3">{pr.stage}</td>
                        <td className="px-4 py-3 text-right">{estimated.toLocaleString("en-ET", { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3 text-right">{actual.toLocaleString("en-ET", { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3">{pr.purpose ?? "—"}</td>
                      </tr>
                    );
                  })}
                  {!filtered.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500" colSpan={6}>
                        No purchase requisitions match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-slate-500">
      <span className="font-medium text-slate-600">{label}</span>
      {children}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  highlight,
  tone,
}: {
  title: string;
  value: string | number;
  highlight?: boolean;
  tone?: "success" | "warn";
}) {
  const toneClass = highlight
    ? "text-cyan-700"
    : tone === "success"
    ? "text-emerald-600"
    : tone === "warn"
    ? "text-amber-600"
    : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-1 text-xl font-semibold ${toneClass}`}>
        {typeof value === "number" ? value : value}
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-2 text-sm font-semibold text-slate-700">{title}</div>
      {children}
    </div>
  );
}
