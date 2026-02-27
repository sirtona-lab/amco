import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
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
const SUCCESS = "#10b981";

const financeRoles = new Set(["FinanceBudget", "FinancePayment"]);
const financeStages = new Set<PRStage>(["FinanceBudget", "FinanceAdminReview", "FinanceOfficer", "FinancePayment"]);
const postFinanceStages = new Set<PRStage>(["QualityAssurance", "GRN_Inventory", "ApprovedDone", "InventoryManager"]);

const toISODate = (value: Date) => value.toISOString().slice(0, 10);
const todayIso = toISODate(new Date());

const downloadFormatter = (value: number) =>
  value.toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function FinanceDashboard() {
  const [prs, setPrs] = useState<PurchaseRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState<string>(toISODate(new Date(new Date().setMonth(new Date().getMonth() - 2))));
  const [to, setTo] = useState<string>(todayIso);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listPurchaseRequisitions();
      setPrs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load finance data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return prs.filter((pr) => {
      const date = (pr.prDate ?? pr.createdAt).slice(0, 10);
      if (from && date < from) return false;
      if (to && date > to) return false;
      return true;
    });
  }, [prs, from, to]);

  const metrics = useMemo(() => {
    let financeQueue = 0;
    let paymentQueue = 0;
    let approvedValue = 0;
    let rejectedCount = 0;
    let exposure = 0;

    filtered.forEach((pr) => {
      const est = getEstimatedTotal(pr);
      if (pr.stage === "FinanceBudget" || pr.stage === "FinanceAdminReview") financeQueue += 1;
      if (pr.stage === "FinancePayment") paymentQueue += 1;
      if (pr.stage === "ApprovedDone") approvedValue += getActualTotal(pr) ?? est;
      if (pr.stage === "Rejected") rejectedCount += 1;
      if (financeStages.has(pr.stage)) exposure += est;
    });

    return {
      financeQueue,
      paymentQueue,
      approvedValue,
      rejectedCount,
      exposure,
    };
  }, [filtered]);

  const valueBySegment = useMemo(() => {
    let preFinance = 0;
    let financeBudget = 0;
    let financeAdmin = 0;
    let financePayment = 0;
    let postFinance = 0;
    let rejected = 0;

    filtered.forEach((pr) => {
      const value = getEstimatedTotal(pr);
      if (pr.stage === "Rejected") {
        rejected += value;
      } else if (pr.stage === "FinanceBudget") {
        financeBudget += value;
      } else if (pr.stage === "FinanceAdminReview") {
        financeAdmin += value;
      } else if (pr.stage === "FinancePayment") {
        financePayment += value;
      } else if (postFinanceStages.has(pr.stage)) {
        postFinance += value;
      } else {
        preFinance += value;
      }
    });

    return [
      { stage: "Pre-Finance", value: preFinance },
      { stage: "Finance Budget", value: financeBudget },
      { stage: "Finance & Admin", value: financeAdmin },
      { stage: "Finance Payment", value: financePayment },
      { stage: "Post-Finance", value: postFinance },
      { stage: "Rejected", value: rejected },
    ];
  }, [filtered]);

  const statusDistribution = useMemo(() => {
    const buckets = { Pending: 0, InFinance: 0, PostFinance: 0, Rejected: 0 };
    filtered.forEach((pr) => {
      if (pr.stage === "Rejected") {
        buckets.Rejected += getEstimatedTotal(pr);
      } else if (financeStages.has(pr.stage)) {
        buckets.InFinance += getEstimatedTotal(pr);
      } else if (postFinanceStages.has(pr.stage)) {
        buckets.PostFinance += getEstimatedTotal(pr);
      } else {
        buckets.Pending += getEstimatedTotal(pr);
      }
    });
    return Object.entries(buckets).map(([name, value]) => ({ name, value }));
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

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Finance Dashboard</h1>
          <p className="text-sm text-slate-500">
            Monitor procurement financial pipeline using live purchase requisition data.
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
          Loading finance metrics…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-5">
            <KPI title="Budget review queue" value={metrics.financeQueue} />
            <KPI title="Payment processing queue" value={metrics.paymentQueue} />
            <KPI title="Finance exposure (ETB)" value={downloadFormatter(metrics.exposure)} tone="money" />
            <KPI title="Approved value (ETB)" value={downloadFormatter(metrics.approvedValue)} tone="success" />
            <KPI title="Rejected requests" value={metrics.rejectedCount} tone={metrics.rejectedCount ? "warn" : undefined} />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Value by finance segment">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={valueBySegment}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="stage" />
                    <YAxis />
                    <Tooltip formatter={downloadFormatter} />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Finance status distribution">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusDistribution} dataKey="value" nameKey="name" outerRadius={100}>
                      {statusDistribution.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={
                            idx === 0 ? TEAL : idx === 1 ? ACCENT : idx === 2 ? SUCCESS : "#f87171"
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={downloadFormatter} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Finance approvals timeline</h2>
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
          </section>
        </>
      )}
    </div>
  );
}

function KPI({
  title,
  value,
  tone,
}: {
  title: string;
  value: string | number;
  tone?: "money" | "success" | "warn";
}) {
  const toneClass =
    tone === "money"
      ? "text-cyan-700"
      : tone === "success"
      ? "text-emerald-600"
      : tone === "warn"
      ? "text-amber-600"
      : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-1 text-2xl font-semibold ${toneClass}`}>
        {typeof value === "number" ? value.toLocaleString("en-ET") : value}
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
