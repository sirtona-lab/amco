import { useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import clsx from "clsx";

/* ---------- Types ---------- */
type RStatus = "Requested" | "FinAuthorized" | "MgmtApproved" | "Rejected";

type Reallocation = {
  id: string;
  fromDept: string;
  toDept: string;
  amount: number;
  reason?: string;
  attachmentUrl?: string; // link to receipt/letter/Drive file (optional)
  raisedBy: string;
  status: RStatus;
  history: { at: string; by: string; action: string; note?: string }[];
};

/* ---------- Demo/seed budgets (available amounts per dept) ---------- */
type BudgetMap = Record<string, number>;
const INITIAL_BUDGETS: BudgetMap = {
  Procurement: 320_000,
  Workshop: 260_000,
  "Office Ops": 180_000,
  "Project A": 140_000,
  Logistics: 120_000,
};

/* ---------- UI helpers ---------- */
const statusBadge = (s: RStatus) =>
  clsx(
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
    s === "Requested" && "bg-amber-100 text-amber-700",
    s === "FinAuthorized" && "bg-indigo-100 text-indigo-700",
    s === "MgmtApproved" && "bg-emerald-100 text-emerald-700",
    s === "Rejected" && "bg-rose-100 text-rose-700"
  );

function today() {
  return new Date().toISOString().slice(0, 10);
}
function num(n: number) {
  return n.toLocaleString("en-ET");
}
function onlyNum(s: string) {
  return s.replace(/[^\d]/g, "");
}

/* ---------- Component ---------- */
export default function Reallocations() {
  const { user } = useAuth();
  const isFinance = user?.email === "finance@amco.com";
  const isCEO = user?.email === "ceo@amco.com";
  const canEditAfterSubmit = isFinance || isCEO; // your “challenge” rule

  // “Available budgets” for guard rail — in real app, fetch from API.
  const [budgets, setBudgets] = useState<BudgetMap>(INITIAL_BUDGETS);

  const [list, setList] = useState<Reallocation[]>([
    {
      id: "RL-001",
      fromDept: "Workshop",
      toDept: "Office Ops",
      amount: 50_000,
      reason: "Unplanned office fit-out",
      attachmentUrl: "",
      raisedBy: "finance@amco.com",
      status: "FinAuthorized",
      history: [
        { at: "2025-09-02", by: "finance@amco.com", action: "Requested" },
        { at: "2025-09-02", by: "finance@amco.com", action: "Finance Authorized" },
      ],
    },
  ]);

  // form
  const [draft, setDraft] = useState({
    fromDept: "",
    toDept: "",
    amount: "",
    reason: "",
    attachmentUrl: "",
  });

  // filters
  const [statusFilter, setStatusFilter] = useState<"All" | RStatus>("All");
  const [deptFilter, setDeptFilter] = useState<string>("All");

  // totals
  const totals = useMemo(() => {
    const totalRequested = list.reduce((s, r) => s + r.amount, 0);
    const totalApproved = list.filter(r => r.status === "MgmtApproved").reduce((s, r) => s + r.amount, 0);
    return { totalRequested, totalApproved };
  }, [list]);

  const filtered = useMemo(() => {
    return list.filter(r => {
      const okStatus = statusFilter === "All" ? true : r.status === statusFilter;
      const okDept =
        deptFilter === "All" ? true : r.fromDept === deptFilter || r.toDept === deptFilter;
      return okStatus && okDept;
    });
  }, [list, statusFilter, deptFilter]);

  /* ---------- Actions ---------- */
  const createRequest = () => {
    if (!isFinance) return alert("Only Finance Manager can create requests.");
    if (!draft.fromDept || !draft.toDept || !draft.amount) return;

    const amount = Number(draft.amount);
    const availableFrom = budgets[draft.fromDept] ?? 0;

    if (draft.fromDept === draft.toDept) {
      return alert("From/To departments must be different.");
    }
    if (amount <= 0) {
      return alert("Amount must be greater than 0.");
    }
    if (amount > availableFrom) {
      return alert(`Cannot reallocate ETB ${num(amount)}. Only ETB ${num(availableFrom)} available in ${draft.fromDept}.`);
    }

    // create request
    const r: Reallocation = {
      id: "RL-" + Math.random().toString(36).slice(2, 7).toUpperCase(),
      fromDept: draft.fromDept,
      toDept: draft.toDept,
      amount,
      reason: draft.reason,
      attachmentUrl: draft.attachmentUrl,
      raisedBy: user?.email || "unknown",
      status: "Requested",
      history: [{ at: today(), by: user?.email || "", action: "Requested", note: draft.reason }],
    };
    setList(prev => [r, ...prev]);

    // local “reserved” effect: hold funds from source while pending
    setBudgets(prev => ({ ...prev, [draft.fromDept]: (prev[draft.fromDept] ?? 0) - amount }));

    setDraft({ fromDept: "", toDept: "", amount: "", reason: "", attachmentUrl: "" });
  };

  const financeAuthorize = (id: string) => {
    if (!isFinance) return alert("Only Finance Manager authorizes.");
    setList(prev =>
      prev.map(r =>
        r.id === id && (r.status === "Requested" || canEditAfterSubmit)
          ? {
              ...r,
              status: "FinAuthorized",
              history: [...r.history, { at: today(), by: user?.email || "", action: "Finance Authorized" }],
            }
          : r
      )
    );
  };

  const mgmtApprove = (id: string) => {
    if (!isCEO) return alert("Only Management/CEO can final-approve.");
    setList(prev =>
      prev.map(r =>
        r.id === id && (r.status === "FinAuthorized" || canEditAfterSubmit)
          ? {
              ...r,
              status: "MgmtApproved",
              history: [...r.history, { at: today(), by: user?.email || "", action: "Final Approved" }],
            }
          : r
      )
    );
    // On final approval, credit target department
    const r = list.find(x => x.id === id);
    if (r) {
      setBudgets(prev => ({
        ...prev,
        [r.toDept]: (prev[r.toDept] ?? 0) + r.amount,
      }));
    }
  };

  const reject = (id: string) => {
    if (!isCEO) return alert("Only Management/CEO can reject.");
    setList(prev =>
      prev.map(r =>
        r.id === id && r.status !== "MgmtApproved"
          ? {
              ...r,
              status: "Rejected",
              history: [...r.history, { at: today(), by: user?.email || "", action: "Rejected" }],
            }
          : r
      )
    );
    // return reserved funds to “from” dept if it was still pending
    const r = list.find(x => x.id === id);
    if (r && (r.status === "Requested" || r.status === "FinAuthorized")) {
      setBudgets(prev => ({
        ...prev,
        [r.fromDept]: (prev[r.fromDept] ?? 0) + r.amount,
      }));
    }
  };

  const exportCSV = () => {
    const rows = [
      ["ID", "From", "To", "Amount", "Status", "Reason", "Attachment", "RaisedBy"],
      ...filtered.map(r => [
        r.id,
        r.fromDept,
        r.toDept,
        r.amount,
        r.status,
        r.reason ?? "",
        r.attachmentUrl ?? "",
        r.raisedBy,
      ]),
    ];
    const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reallocations_${today()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ---------- UI ---------- */
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-xl font-semibold">Reallocations (F1b)</h2>
          <p className="text-xs text-gray-500">
            Finance authorizes & Management finally approves. Logged in as <b>{user?.email}</b>
          </p>
        </div>
        <button onClick={exportCSV} className="px-3 py-2 bg-gray-200 rounded-lg text-sm hover:bg-gray-300">
          Export CSV
        </button>
      </div>

      {/* Budget snapshot */}
      <div className="bg-white rounded-xl border p-4">
        <div className="font-semibold text-gray-700 mb-2">Available Budgets (ETB)</div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {Object.entries(budgets).map(([dept, amt]) => (
            <div key={dept} className="rounded-lg border p-3 text-sm bg-gray-50">
              <div className="text-gray-500">{dept}</div>
              <div className={clsx("font-semibold", amt < 0 && "text-rose-600")}>ETB {num(amt)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Create form */}
      <div className="bg-white rounded-xl border p-4">
        <div className="font-semibold text-gray-700 mb-2">New Reallocation</div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div>
            <label className="text-xs text-gray-500">From Dept</label>
            <input
              value={draft.fromDept}
              onChange={(e) => setDraft({ ...draft, fromDept: e.target.value })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="Workshop"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">To Dept</label>
            <input
              value={draft.toDept}
              onChange={(e) => setDraft({ ...draft, toDept: e.target.value })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="Office Ops"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Amount (ETB)</label>
            <input
              value={draft.amount}
              onChange={(e) => setDraft({ ...draft, amount: onlyNum(e.target.value) })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="50000"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Reason</label>
            <input
              value={draft.reason}
              onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="Unplanned expense"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Attachment URL (optional)</label>
            <input
              value={draft.attachmentUrl}
              onChange={(e) => setDraft({ ...draft, attachmentUrl: e.target.value })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="https://drive.google.com/…"
            />
          </div>
        </div>
        <div className="mt-3">
          <button
            onClick={createRequest}
            className={clsx(
              "px-4 py-2 rounded-lg text-cyan-800",
              isFinance ? "bg-[#357482] hover:bg-[#2b5f69]" : "bg-gray-400 cursor-not-allowed"
            )}
            disabled={!isFinance}
          >
            Submit Request
          </button>
        </div>
      </div>

      {/* Filters + Totals */}
      <div className="bg-white rounded-xl border p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm text-gray-700 font-medium">Filters</div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            {["All", "Requested", "FinAuthorized", "MgmtApproved", "Rejected"].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            {["All", ...Object.keys(budgets)].map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <div className="ml-auto flex gap-6 text-sm">
            <div>Total Requested: <b>ETB {num(totals.totalRequested)}</b></div>
            <div>Final Approved: <b className="text-emerald-700">ETB {num(totals.totalApproved)}</b></div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border p-4">
        <div className="font-semibold text-gray-700 mb-2">Reallocation Requests</div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left bg-gray-100">
              <tr>
                <th className="p-2">ID</th>
                <th className="p-2">From</th>
                <th className="p-2">To</th>
                <th className="p-2">Amount</th>
                <th className="p-2">Status</th>
                <th className="p-2">Attachment</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => (
                <tr key={r.id} className="border-t align-top">
                  <td className="p-2">{r.id}</td>
                  <td className="p-2">{r.fromDept}</td>
                  <td className="p-2">{r.toDept}</td>
                  <td className="p-2">ETB {num(r.amount)}</td>
                  <td className="p-2"><span className={statusBadge(r.status)}>{r.status}</span></td>
                  <td className="p-2">
                    {r.attachmentUrl ? (
                      <a className="text-[#357482] underline" href={r.attachmentUrl} target="_blank" rel="noreferrer">
                        Open
                      </a>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="p-2 space-x-2 whitespace-nowrap">
                    {(r.status === "Requested" || canEditAfterSubmit) && (
                      <button
                        onClick={() => financeAuthorize(r.id)}
                        className={clsx("px-3 py-1 rounded text-cyan-800", isFinance ? "bg-indigo-600" : "bg-gray-400")}
                        disabled={!isFinance}
                      >
                        Finance Authorize
                      </button>
                    )}
                    {(r.status === "FinAuthorized" || canEditAfterSubmit) && (
                      <>
                        <button
                          onClick={() => mgmtApprove(r.id)}
                          className={clsx("px-3 py-1 rounded text-cyan-800", isCEO ? "bg-emerald-600" : "bg-gray-400")}
                          disabled={!isCEO}
                        >
                          Final Approve
                        </button>
                        <button
                          onClick={() => reject(r.id)}
                          className={clsx("px-3 py-1 rounded text-cyan-800", isCEO ? "bg-rose-600" : "bg-gray-400")}
                          disabled={!isCEO}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {/* History popover-inline */}
                    <details className="inline-block">
                      <summary className="cursor-pointer select-none px-3 py-1 rounded bg-gray-200">History</summary>
                      <div className="mt-2 p-3 border rounded bg-gray-50">
                        <ul className="space-y-1">
                          {r.history.map((h, i) => (
                            <li key={i} className="text-xs text-gray-600">
                              <b>{h.at}</b> — {h.action} <span className="text-gray-400">by {h.by}</span>
                              {h.note ? <> — <i>{h.note}</i></> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
