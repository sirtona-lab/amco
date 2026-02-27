import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import {
  listPurchaseRequisitions,
  type PurchaseRequisition,
  type PRStage,
  deriveOrigin,
  getEstimatedTotal,
  getActualTotal,
} from "../../lib/prs";
import { fmt } from "./lib/Types";

type ViewMode = "Daily" | "Weekly" | "Monthly";

const TEAL = "#357482";
const ACCENT = "#60a5fa";

const todayIso = new Date().toISOString().slice(0, 10);

const toISODate = (value: Date) => value.toISOString().slice(0, 10);
const startOfWeek = (date: Date) => {
  const next = new Date(date);
  const day = next.getDay() || 7; // Monday baseline
  if (day !== 1) next.setHours(-24 * (day - 1));
  return toISODate(next);
};
const endOfWeek = (date: Date) => {
  const next = new Date(date);
  const day = next.getDay() || 7;
  if (day !== 7) next.setHours(24 * (7 - day));
  return toISODate(next);
};

const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
  const escape = (value: string | number) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escape).join(","),
    ...rows.map((row) => row.map(escape).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export default function ProcurementReports() {
  const [prs, setPrs] = useState<PurchaseRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<ViewMode>("Daily");
  const [dailyDate, setDailyDate] = useState<string>(todayIso);
  const [weekDate, setWeekDate] = useState<string>(todayIso);
  const [month, setMonth] = useState<string>(todayIso.slice(0, 7));
  const [stageFilter, setStageFilter] = useState<"" | PRStage>("");
  const [originFilter, setOriginFilter] = useState<"" | "Material Request" | "Direct PR">("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listPurchaseRequisitions();
      setPrs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load purchase requisitions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (!prs.length) return [] as PurchaseRequisition[];
    return prs.filter((pr) => {
      const prDate = (pr.prDate ?? pr.createdAt).slice(0, 10);
      if (view === "Daily" && prDate !== dailyDate) return false;
      if (view === "Weekly") {
        const start = startOfWeek(new Date(weekDate));
        const end = endOfWeek(new Date(weekDate));
        if (prDate < start || prDate > end) return false;
      }
      if (view === "Monthly" && prDate.slice(0, 7) !== month) return false;
      if (stageFilter && pr.stage !== stageFilter) return false;
      if (originFilter && deriveOrigin(pr) !== originFilter) return false;
      return true;
    });
  }, [prs, view, dailyDate, weekDate, month, stageFilter, originFilter]);

  const statusBuckets = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((pr) => {
      const current = map.get(pr.stage) ?? 0;
      map.set(pr.stage, current + getEstimatedTotal(pr));
    });
    return Array.from(map.entries()).map(([status, value]) => ({ status, value }));
  }, [filtered]);

  const originBuckets = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((pr) => {
      const origin = deriveOrigin(pr);
      const current = map.get(origin) ?? 0;
      map.set(origin, current + getEstimatedTotal(pr));
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filtered]);

  const purchasedSplit = useMemo(() => {
    let purchased = 0;
    let pending = 0;
    filtered.forEach((pr) => {
      const value = getEstimatedTotal(pr);
      if (pr.stage === "ApprovedDone") {
        purchased += getActualTotal(pr) || value;
      } else {
        pending += value;
      }
    });
    return [
      { name: "Approved / Delivered", value: purchased },
      { name: "Still in pipeline", value: pending },
    ];
  }, [filtered]);

  const lineSeries = useMemo(() => {
    if (view !== "Monthly") return [];
    const map = new Map<string, { est: number; act: number }>();
    filtered.forEach((pr) => {
      const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
      const slot = map.get(date) ?? { est: 0, act: 0 };
      slot.est += getEstimatedTotal(pr);
      slot.act += getActualTotal(pr) ?? 0;
      map.set(date, slot);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, { est, act }]) => ({ date, Estimated: est, Actual: act }));
  }, [filtered, view]);

  const totals = useMemo(() => {
    const estimated = filtered.reduce((sum, pr) => sum + getEstimatedTotal(pr), 0);
    const actual = filtered.reduce((sum, pr) => sum + (getActualTotal(pr) ?? 0), 0);
    const count = filtered.length;
    return { count, estimated, actual };
  }, [filtered]);

  const exportCsv = () => {
    const headers = [
      "PR Date",
      "Reference",
      "Stage",
      "Origin",
      "Est T.Price (ETB)",
      "Actual T.Price (ETB)",
      "Purpose",
      "Site",
    ];
    const rows = filtered.map((pr) => [
      (pr.prDate ?? pr.createdAt).slice(0, 10),
      pr.refNo,
      pr.stage,
      deriveOrigin(pr),
      getEstimatedTotal(pr).toFixed(2),
      (getActualTotal(pr) ?? 0).toFixed(2),
      pr.purpose ?? "",
      pr.materialRequest?.site ?? "",
    ]);
    const suffix =
      view === "Daily"
        ? dailyDate
        : view === "Weekly"
        ? `${startOfWeek(new Date(weekDate))}_to_${endOfWeek(new Date(weekDate))}`
        : month;
    downloadCsv(`procurement-report-${view.toLowerCase()}-${suffix}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Procurement Reports</h1>
          <p className="text-sm text-slate-500">
            Analyse purchase requisitions with real data. Filters apply to charts and tables below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-full bg-white px-2 py-1 text-xs text-slate-500">
            <button
              onClick={() => setView("Daily")}
              className={`rounded-full px-3 py-1 font-semibold ${
                view === "Daily" ? "bg-cyan-100 text-[#357482]" : ""
              }`}
            >
              Daily
            </button>
            <button
              onClick={() => setView("Weekly")}
              className={`rounded-full px-3 py-1 font-semibold ${
                view === "Weekly" ? "bg-cyan-100 text-[#357482]" : ""
              }`}
            >
              Weekly
            </button>
            <button
              onClick={() => setView("Monthly")}
              className={`rounded-full px-3 py-1 font-semibold ${
                view === "Monthly" ? "bg-cyan-100 text-[#357482]" : ""
              }`}
            >
              Monthly
            </button>
          </div>
          <button
            onClick={exportCsv}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Export CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {view === "Daily" && (
          <FilterGroup label="Date">
            <input
              type="date"
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </FilterGroup>
        )}
        {view === "Weekly" && (
          <FilterGroup label="Any date in week">
            <input
              type="date"
              value={weekDate}
              onChange={(e) => setWeekDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </FilterGroup>
        )}
        {view === "Monthly" && (
          <FilterGroup label="Month">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </FilterGroup>
        )}
        <FilterGroup label="Stage">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as PRStage | "")}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All</option>
            {[
              "Draft",
              "StoreKeeper",
              "LogisticsOfficer",
              "PlantManager",
              "ProcurementOfficer",
              "DeputyCEO",
              "CEO",
              "FinanceBudget",
              "FieldProcurement",
              "FinanceAdminReview",
              "FinancePayment",
              "QualityAssurance",
              "GRN_Inventory",
              "Rejected",
              "ApprovedDone",
            ].map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
        </FilterGroup>
        <FilterGroup label="Origin">
          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as typeof originFilter)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All</option>
            <option value="Material Request">Material Request</option>
            <option value="Direct PR">Direct PR</option>
          </select>
        </FilterGroup>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          Loading procurement reports…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SummaryCard title="Records in view" value={totals.count} />
            <SummaryCard title="Est T.Price (ETB)" value={totals.estimated.toFixed(2)} highlight />
            <SummaryCard title="Actual T.Price (ETB)" value={totals.actual.toFixed(2)} tone="success" />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="Status breakdown (value)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusBuckets}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="status" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => value.toLocaleString("en-ET")} />
                    <Legend />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Origin mix (value)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={originBuckets} dataKey="value" nameKey="name" outerRadius={90}>
                      {originBuckets.map((_, idx) => (
                        <Cell key={idx} fill={idx === 0 ? TEAL : ACCENT} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString("en-ET")} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Purchased vs pending">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={purchasedSplit} dataKey="value" nameKey="name" outerRadius={90}>
                      <Cell key="approved" fill="#10b981" />
                      <Cell key="pending" fill="#fbbf24" />
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString("en-ET")} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          {view === "Monthly" && (
            <Card title="Daily value trend (monthly view)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lineSeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => value.toLocaleString("en-ET")} />
                    <Legend />
                    <Line type="monotone" dataKey="Estimated" stroke={TEAL} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="Actual" stroke="#10b981" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-700">Purchase requisitions</h2>
              <span className="text-xs text-slate-500">
                Showing {filtered.length} of {prs.length} records
              </span>
            </header>
            <div className="max-h-[55vh] overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Reference</th>
                    <th className="px-4 py-3 text-left">Origin</th>
                    <th className="px-4 py-3 text-left">Stage</th>
                    <th className="px-4 py-3 text-right">Est T.Price (ETB)</th>
                    <th className="px-4 py-3 text-right">Actual T.Price (ETB)</th>
                    <th className="px-4 py-3 text-left">Purpose / Site</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((pr) => {
                    const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
                    const estimated = getEstimatedTotal(pr);
                    const actual = getActualTotal(pr) ?? 0;
                    const origin = deriveOrigin(pr);
                    const site = pr.materialRequest?.site ?? pr.materialRequest?.refNo ?? "—";
                    return (
                      <tr key={pr.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3">{date}</td>
                        <td className="px-4 py-3">{pr.refNo}</td>
                        <td className="px-4 py-3">{origin}</td>
                        <td className="px-4 py-3">{pr.stage}</td>
                        <td className="px-4 py-3 text-right">{estimated.toLocaleString("en-ET", { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3 text-right">{actual.toLocaleString("en-ET", { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-700">{pr.purpose ?? "—"}</div>
                          <div className="text-xs text-slate-500">{site}</div>
                        </td>
                      </tr>
                    );
                  })}
                  {!filtered.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500" colSpan={7}>
                        No requisitions match the current filters.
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

function SummaryCard({ title, value, highlight, tone }: { title: string; value: string | number; highlight?: boolean; tone?: "success" }) {
  const classes = highlight
    ? "text-cyan-700"
    : tone === "success"
    ? "text-emerald-600"
    : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-2 text-xl font-semibold ${classes}`}>{typeof value === "number" ? fmt(value) : value}</div>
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
