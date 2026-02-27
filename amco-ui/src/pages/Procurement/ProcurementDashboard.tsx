import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import { fmt, TEAL } from "./lib/Types";
import {
  listPurchaseRequisitions,
  type PurchaseRequisition,
  type PRStage,
  deriveOrigin,
  getEstimatedTotal,
  getActualTotal,
} from "../../lib/prs";

const purchasedStages: ReadonlySet<PRStage> = new Set([
  "FieldProcurement",
  "FinanceAdminReview",
  "FinancePayment",
  "QualityAssurance",
  "GRN_Inventory",
  "ApprovedDone",
  "LogisticsManager",
  "FinanceOfficer",
  "InventoryManager",
]);

const closedStages: ReadonlySet<PRStage> = new Set(["ApprovedDone", "Rejected"]);

const STAGE_OPTIONS: PRStage[] = [
  "Draft",
  "OfficeProcurement",
  "LogisticsManager",
  "FinanceOfficer",
  "InventoryManager",
  "StoreKeeper",
  "LogisticsOfficer",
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
];

const todayIso = new Date().toISOString().slice(0, 10);

const addDays = (base: Date, nb: number) => {
  const next = new Date(base);
  next.setDate(next.getDate() + nb);
  return next;
};

const toISODate = (value: Date) => value.toISOString().slice(0, 10);

const formatCurrency = (value: number) =>
  value.toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type DailyPoint = { date: string; count: number; value: number };
type StageBucket = { stage: string; value: number };
type OriginBucket = { origin: string; value: number };
type SiteBucket = { site: string; value: number };

export default function ProcurementDashboard() {
  const [prs, setPrs] = useState<PurchaseRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(() => toISODate(addDays(new Date(), -30)));
  const [to, setTo] = useState(() => todayIso);
  const [stageFilter, setStageFilter] = useState<"" | PRStage>("");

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
      const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
      if (from && date < from) return false;
      if (to && date > to) return false;
      if (stageFilter && pr.stage !== stageFilter) return false;
      return true;
    });
  }, [prs, from, to, stageFilter]);

  const kpis = useMemo(() => {
    if (!filtered.length)
      return {
        total: 0,
        pendingCount: 0,
        financeExposure: 0,
        deliveredValue: 0,
        todayCount: 0,
      };

    const financeStages = new Set<PRStage>(["FinanceBudget", "FinanceAdminReview", "FinancePayment"]);

    let total = 0;
    let pendingCount = 0;
    let financeExposure = 0;
    let deliveredValue = 0;
    let todayCount = 0;

    filtered.forEach((pr) => {
      const est = getEstimatedTotal(pr);
      const actual = getActualTotal(pr);
      total += 1;
      if (!closedStages.has(pr.stage)) pendingCount += 1;
      if (financeStages.has(pr.stage)) financeExposure += est;
      if (pr.stage === "ApprovedDone") deliveredValue += actual || est;
      if ((pr.prDate ?? pr.createdAt).slice(0, 10) === todayIso) todayCount += 1;
    });

    return {
      total,
      pendingCount,
      financeExposure,
      deliveredValue,
      todayCount,
    };
  }, [filtered]);

  const dailySeries = useMemo<DailyPoint[]>(() => {
    const buckets = new Map<string, { count: number; value: number }>();
    filtered.forEach((pr) => {
      const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
      const entry = buckets.get(date) ?? { count: 0, value: 0 };
      entry.count += 1;
      entry.value += getEstimatedTotal(pr);
      buckets.set(date, entry);
    });
    return Array.from(buckets.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, { count, value }]) => ({ date, count, value }));
  }, [filtered]);

  const stageBuckets = useMemo<StageBucket[]>(() => {
    const buckets = new Map<string, number>();
    filtered.forEach((pr) => {
      const current = buckets.get(pr.stage) ?? 0;
      buckets.set(pr.stage, current + getEstimatedTotal(pr));
    });
    return Array.from(buckets.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([stage, value]) => ({ stage, value }));
  }, [filtered]);

  const originBuckets = useMemo<OriginBucket[]>(() => {
    const buckets = new Map<string, number>();
    filtered.forEach((pr) => {
      const origin = deriveOrigin(pr);
      const current = buckets.get(origin) ?? 0;
      buckets.set(origin, current + getEstimatedTotal(pr));
    });
    return Array.from(buckets.entries()).map(([origin, value]) => ({ origin, value }));
  }, [filtered]);

  const siteBuckets = useMemo<SiteBucket[]>(() => {
    const buckets = new Map<string, number>();
    filtered.forEach((pr) => {
      const site = pr.materialRequest?.site?.trim() || pr.materialRequest?.refNo || "Unspecified";
      const current = buckets.get(site) ?? 0;
      buckets.set(site, current + getEstimatedTotal(pr));
    });
    return Array.from(buckets.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([site, value]) => ({ site, value }));
  }, [filtered]);

  const totals = useMemo(() => {
    const totalValue = filtered.reduce((sum, pr) => sum + getEstimatedTotal(pr), 0);
    const purchasedValue = filtered
      .filter((pr) => purchasedStages.has(pr.stage))
      .reduce((sum, pr) => sum + (getActualTotal(pr) || getEstimatedTotal(pr)), 0);
    return { totalValue, purchasedValue };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Procurement Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time overview of purchase requisitions across all stages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col text-xs text-slate-500">
            <label className="mb-1 font-medium text-slate-600">From</label>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </div>
          <div className="flex flex-col text-xs text-slate-500">
            <label className="mb-1 font-medium text-slate-600">To</label>
            <input
              type="date"
              value={to}
              min={from}
              max={todayIso}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </div>
          <div className="flex flex-col text-xs text-slate-500">
            <label className="mb-1 font-medium text-slate-600">Stage</label>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as PRStage | "")}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            >
              <option value="">All stages</option>
              {STAGE_OPTIONS.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={load}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          Loading procurement data…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <KPI title="Requests in range" value={kpis.total} />
            <KPI title="Pending approvals" value={kpis.pendingCount} />
            <KPI title="Finance exposure (ETB)" value={formatCurrency(kpis.financeExposure)} tone="money" />
            <KPI title="Delivered value (ETB)" value={formatCurrency(kpis.deliveredValue)} tone="success" />
            <KPI title="Created today" value={kpis.todayCount} />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="Requests trend">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="count"
                      stroke={TEAL}
                      strokeWidth={2}
                      dot={false}
                      name="Requests"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="value"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      dot={false}
                      name="Value (ETB)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Origin of requests (value)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={originBuckets} dataKey="value" nameKey="origin" outerRadius={90}>
                      {originBuckets.map((_, idx) => (
                        <Cell key={idx} fill={idx === 0 ? TEAL : "#60a5fa"} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Value by stage (ETB)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stageBuckets}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="stage" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Top project sites (value)">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={siteBuckets}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="site" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Bar dataKey="value" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Summary">
              <ul className="space-y-3 text-sm text-slate-600">
                <li className="flex justify-between">
                  <span>Total value in range</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(totals.totalValue)}</span>
                </li>
                <li className="flex justify-between">
                  <span>Value in purchased/delivered stages</span>
                  <span className="font-semibold text-emerald-600">{formatCurrency(totals.purchasedValue)}</span>
                </li>
                <li className="flex justify-between">
                  <span>Origin split</span>
                  <span>
                    {originBuckets.map((bucket) => `${bucket.origin}: ${formatCurrency(bucket.value)}`).join(" • ")}
                  </span>
                </li>
                <li className="flex justify-between">
                  <span>Latest refresh</span>
                  <span>{new Date().toLocaleString()}</span>
                </li>
              </ul>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

function KPI({ title, value, tone }: { title: string; value: string | number; tone?: "money" | "success" }) {
  const toneClasses =
    tone === "money"
      ? "text-cyan-700"
      : tone === "success"
      ? "text-emerald-600"
      : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-1 text-2xl font-semibold ${toneClasses}`}>
        {typeof value === "number" ? fmt(value) : value}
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
