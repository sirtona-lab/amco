import { useMemo } from "react";

const sampleApprovals = [
  { id: "PR-20251118-001", site: "Project Alpha", raisedBy: "Office Manager", amount: 120000, aging: 2 },
  { id: "PR-20251117-004", site: "Project Beta", raisedBy: "Plant", amount: 54000, aging: 4 },
  { id: "PR-20251115-010", site: "HQ", raisedBy: "Office", amount: 18000, aging: 6 },
];

const sampleMovements = [
  { title: "Stock Requests", value: 12, trend: +3 },
  { title: "Goods Received", value: 8, trend: -1 },
  { title: "Returns", value: 2, trend: 0 },
];

export default function LogisticsManagerDashboard() {
  const totals = useMemo(() => ({
    pendingApprovals: sampleApprovals.length,
    stockAlerts: 5,
    receiptsDue: 9,
  }), []);

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Logistics Manager Overview</h1>
        <p className="text-sm text-slate-500">Consolidated approvals, movements, and alerts for all sites.</p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <DashboardCard label="Pending Approvals" value={totals.pendingApprovals} caption="Awaiting your action" />
        <DashboardCard label="Stock Alerts" value={totals.stockAlerts} caption="Below minimum" tone="warning" />
        <DashboardCard label="Receipts Pending" value={totals.receiptsDue} caption="Need follow-up" tone="danger" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Approvals in Queue</h2>
            <span className="text-xs uppercase tracking-wide text-slate-500">This week</span>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {sampleApprovals.map((pr) => (
              <article key={pr.id} className="py-3">
                <div className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{pr.id}</p>
                    <p className="text-slate-500">{pr.site} · {pr.raisedBy}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-900">{pr.amount.toLocaleString()} ETB</p>
                    <p className="text-xs text-slate-500">Aging: {pr.aging}d</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Movement Snapshot</h2>
            <span className="text-xs uppercase tracking-wide text-slate-500">Rolling 7 days</span>
          </div>
          <div className="mt-6 space-y-4">
            {sampleMovements.map((row) => (
              <div key={row.title} className="flex items-center justify-between border-b border-slate-100 pb-4 last:border-b-0 last:pb-0">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{row.title}</p>
                  <p className="text-xs text-slate-500">vs previous period</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-semibold text-slate-900">{row.value}</p>
                  <p className={row.trend >= 0 ? "text-xs text-emerald-600" : "text-xs text-rose-600"}>
                    {row.trend >= 0 ? "▲" : "▼"} {Math.abs(row.trend)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function DashboardCard({ label, value, caption, tone }: { label: string; value: number; caption: string; tone?: "warning" | "danger" }) {
  const toneClass = tone === "warning" ? "bg-amber-50 text-amber-700" : tone === "danger" ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-600";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-slate-900">{value}</p>
      <p className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-medium ${toneClass}`}>{caption}</p>
    </div>
  );
}
