import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import clsx from "clsx";
import {
  fetchBudgetSections,
  fetchBudgetSummary,
  fetchBudgetRequests,
  type BudgetSection,
  type BudgetEntry,
  type BudgetRequest,
  type BudgetSummary,
} from "../../lib/budget";

const TAX_RATE = 878368.7507705 / 2561053.57363;
const CONTINGENCY_RATE = 0.02;

type Entry = BudgetEntry;

const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

const REQUEST_STATUS = {
  Pending: "bg-amber-100 text-amber-700",
  Approved: "bg-emerald-100 text-emerald-700",
  Rejected: "bg-rose-100 text-rose-700",
} as const;

export default function Budget() {
  const { user } = useAuth();
  const role = user?.role ?? null;
  const allowedRoles = new Set(["FinancePayment", "DeputyCEO", "CEO"]);
  const canInitiate = role === "FinancePayment";
  const canApprove = role === "DeputyCEO" || role === "CEO";
  const canEdit = role === "FinancePayment" || role === "CEO";

  const [sections, setSections] = useState<BudgetSection[]>([]);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [requests, setRequests] = useState<BudgetRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fromId: "", toId: "", amount: "", reason: "" });
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    if (!allowedRoles.has(role ?? "")) return;
    let active = true;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const [sectionsData, summaryData, requestsData] = await Promise.all([
          fetchBudgetSections(),
          fetchBudgetSummary(),
          fetchBudgetRequests(),
        ]);
        if (!active) return;
        setSections(sectionsData);
        setSummary(summaryData);
        setRequests(requestsData);
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to load budget data");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [role, allowedRoles]);

  const flatEntries = useMemo(() => {
    return sections.flatMap((section) =>
      section.entries.map((entry) => ({ ...entry, sectionId: section.id, sectionTitle: section.title, kind: section.kind }))
    );
  }, [sections]);

  const entryMap = useMemo(() => {
    const map = new Map<string, { sectionId: string; entry: Entry }>();
    sections.forEach((section) => {
      section.entries.forEach((entry) => {
        map.set(entry.id, { sectionId: section.id, entry });
      });
    });
    return map;
  }, [sections]);

  const totals = useMemo(() => {
    if (sections.length === 0 && summary) {
      const grossMargin = summary.revenue ? (summary.profitBeforeTax / summary.revenue) * 100 : 0;
      const netMargin = summary.revenue ? (summary.netProfit / summary.revenue) * 100 : 0;
      return {
        revenue: summary.revenue,
        expense: summary.expense,
        profitBeforeTax: summary.profitBeforeTax,
        profitTax: summary.profitTax,
        netProfit: summary.netProfit,
        contingency: summary.contingency,
        grossMargin,
        netMargin,
      };
    }
    let revenue = 0;
    let expense = 0;
    sections.forEach((section) => {
      const sum = section.entries.reduce((s, e) => s + e.value, 0);
      if (section.kind === "income") revenue += sum;
      else expense += sum;
    });
    const profitBeforeTax = revenue - expense;
    const profitTax = Math.max(0, profitBeforeTax * TAX_RATE);
    const netProfit = profitBeforeTax - profitTax;
    const contingency = Math.max(0, profitBeforeTax * CONTINGENCY_RATE);
    const grossMargin = revenue ? (profitBeforeTax / revenue) * 100 : 0;
    const netMargin = revenue ? (netProfit / revenue) * 100 : 0;
    return { revenue, expense, profitBeforeTax, profitTax, netProfit, contingency, grossMargin, netMargin };
  }, [sections, summary]);

  const updateEntry = (entryId: string, value: number) => {
    setSections((prev) =>
      prev.map((section) => ({
        ...section,
        entries: section.entries.map((entry) => (entry.id === entryId ? { ...entry, value } : entry)),
      }))
    );
  };

  const adjustEntry = (entryId: string, delta: number) => {
    setSections((prev) =>
      prev.map((section) => ({
        ...section,
        entries: section.entries.map((entry) =>
          entry.id === entryId ? { ...entry, value: Math.max(0, entry.value + delta) } : entry
        ),
      }))
    );
  };

  const submitRequest = () => {
    setMessage("");
    if (!canInitiate) {
      setMessage("Only Finance Payment can initiate reallocations.");
      return;
    }
    const amount = Number(form.amount);
    if (!form.fromId || !form.toId || !amount || amount <= 0) {
      setMessage("Please provide valid from/to accounts and amount.");
      return;
    }
    if (form.fromId === form.toId) {
      setMessage("Source and destination must be different.");
      return;
    }
    const source = entryMap.get(form.fromId);
    if (!source) {
      setMessage("Source account not found.");
      return;
    }
    if (source.entry.value < amount) {
      setMessage("Insufficient budget in source item.");
      return;
    }
    const request: BudgetRequest = {
      id: `REQ-${Date.now().toString(36)}`,
      fromId: form.fromId,
      toId: form.toId,
      amount,
      reason: form.reason,
      raisedBy: user?.email ?? "finance@amco.com",
      status: "Pending",
      history: [{ at: today(), by: user?.email ?? "finance@amco.com", action: "Requested" }],
    };
    setRequests((prev) => [request, ...prev]);
    setForm({ fromId: "", toId: "", amount: "", reason: "" });
  };

  const approveRequest = (id: string, approve: boolean) => {
    if (!canApprove) {
      setMessage("Only Deputy CEO or CEO can approve/reject requests.");
      return;
    }
    setRequests((prev) =>
      prev.map((req) => {
        if (req.id !== id || req.status !== "Pending") return req;
        const nextStatus = approve ? "Approved" : "Rejected";
        if (approve) {
          adjustEntry(req.fromId, -req.amount);
          adjustEntry(req.toId, req.amount);
        }
        return {
          ...req,
          status: nextStatus,
          history: [...req.history, { at: today(), by: user?.email ?? "", action: nextStatus }],
        };
      })
    );
  };

  const statusBadge = (status: keyof typeof REQUEST_STATUS) =>
    clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", REQUEST_STATUS[status]);

  if (!allowedRoles.has(role ?? "")) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        Budget allocation & reallocation tools are reserved for Finance Payment, Deputy CEO, or CEO roles.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm uppercase tracking-wide text-gray-500">ALAZAR MAMO CONSTRUCTION</p>
        <h1 className="text-3xl font-extrabold text-slate-900">Budget Allocation & Reallocation</h1>
        <p className="text-sm text-gray-500">Draft forecast for Hamle 1, 2017 – Sene 30, 2018 E.C.</p>
      </header>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}
      {loading && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">
          Loading latest budget data…
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Total Revenue" value={totals.revenue} tone="text-emerald-600" />
        <SummaryCard label="Total Expenses" value={totals.expense} tone="text-rose-600" />
        <SummaryCard label="Profit Before Tax" value={totals.profitBeforeTax} tone="text-blue-600" />
        <SummaryCard label="Net Profit" value={totals.netProfit} tone="text-indigo-600" />
      </section>

      {sections.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Budget line items will appear once data loads.
        </div>
      ) : (
        <section className="grid gap-6 lg:grid-cols-2">
          {sections.map((section) => (
            <div key={section.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-slate-800">{section.title}</h2>
                <span className="text-sm font-medium text-slate-500">
                  {fmt.format(section.entries.reduce((s, e) => s + e.value, 0))} ETB
                </span>
              </div>
              <div className="space-y-3">
                {section.entries.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{entry.label}</p>
                    </div>
                    {canEdit ? (
                      <input
                        type="number"
                        value={entry.value}
                        onChange={(e) => updateEntry(entry.id, Number(e.target.value) || 0)}
                        className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm"
                      />
                    ) : (
                      <p className="text-sm font-semibold">{fmt.format(entry.value)}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">Reallocation Requests</h2>
            <p className="text-sm text-gray-500">Finance Payment raises requests; Deputy CEO / CEO approve or reject.</p>
          </div>
          {message && <span className="text-sm text-rose-600">{message}</span>}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <select
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={form.fromId}
            onChange={(e) => setForm((prev) => ({ ...prev, fromId: e.target.value }))}
            disabled={!flatEntries.length}
          >
            <option value="">From sub-account…</option>
            {flatEntries.map((entry) => (
              <option key={`from-${entry.id}`} value={entry.id}>
                {entry.sectionTitle} — {entry.label}
              </option>
            ))}
          </select>
          <select
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={form.toId}
            onChange={(e) => setForm((prev) => ({ ...prev, toId: e.target.value }))}
            disabled={!flatEntries.length}
          >
            <option value="">To sub-account…</option>
            {flatEntries.map((entry) => (
              <option key={`to-${entry.id}`} value={entry.id}>
                {entry.sectionTitle} — {entry.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Amount"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={form.amount}
            onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
          />
          <input
            type="text"
            placeholder="Reason"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={form.reason}
            onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
          />
        </div>
        <button
          onClick={submitRequest}
          className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          disabled={!canInitiate}
        >
          Submit reallocation
        </button>

        <div className="divide-y rounded-xl border border-slate-100">
          {requests.length === 0 && <p className="p-4 text-sm text-slate-500">No reallocation requests yet.</p>}
          {requests.map((req) => (
            <div key={req.id} className="grid gap-3 p-4 md:grid-cols-5">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">From</p>
                <p className="font-semibold text-slate-800">{entryMap.get(req.fromId)?.entry.label ?? req.fromId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">To</p>
                <p className="font-semibold text-slate-800">{entryMap.get(req.toId)?.entry.label ?? req.toId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Amount</p>
                <p className="font-semibold text-slate-800">{fmt.format(req.amount)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Reason</p>
                <p className="text-sm text-slate-700">{req.reason || "—"}</p>
                <p className="text-xs text-slate-400">Raised by {req.raisedBy}</p>
              </div>
              <div className="space-y-2">
                <span className={statusBadge(req.status)}>{req.status}</span>
                <div className="flex gap-2">
                  <button
                    className="rounded-full border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-30"
                    disabled={!canApprove || req.status !== "Pending"}
                    onClick={() => approveRequest(req.id, true)}
                  >
                    Approve
                  </button>
                  <button
                    className="rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-30"
                    disabled={!canApprove || req.status !== "Pending"}
                    onClick={() => approveRequest(req.id, false)}
                  >
                    Reject
                  </button>
                </div>
              </div>
              <div className="md:col-span-5">
                <p className="text-xs uppercase tracking-wide text-slate-500">History</p>
                <div className="text-xs text-slate-600">
                  {req.history.map((item, idx) => (
                    <div key={idx}>{item.at}: {item.by} — {item.action}</div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-semibold text-slate-800 mb-3">Profitability Snapshot</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <Metric label="Profit Tax" value={totals.profitTax} />
          <Metric label="Contingency Allowance (2%)" value={totals.contingency} />
          <Metric label="Gross Profit Margin" value={totals.grossMargin} isPercentage />
          <Metric label="Net Profit Margin" value={totals.netMargin} isPercentage />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Percentages update automatically as allocations shift. Contingency is calculated as 2% of the current profit before tax.
        </p>
      </section>
    </div>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{fmt.format(value)}</p>
    </div>
  );
}

function Metric({ label, value, isPercentage }: { label: string; value: number; isPercentage?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-semibold text-slate-900">
        {isPercentage ? `${value.toFixed(2)}%` : fmt.format(value)}
      </p>
    </div>
  );
}
