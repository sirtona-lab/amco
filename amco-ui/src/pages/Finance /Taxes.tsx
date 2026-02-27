// src/pages/Finance/Taxes.tsx
import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import clsx from "clsx";

/* ---------------------- helpers ---------------------- */
const fmt = (n: number) => Number(n || 0).toLocaleString("en-ET");
const today = () => new Date().toISOString().slice(0, 10);
const AMCO = "#357482";

function Toolbar({
  title, search, setSearch, right,
}: { title: string; search: string; setSearch: (v: string) => void; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => history.back()} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">← Back</button>
      <h2 className="text-xl font-semibold ml-1">{title}</h2>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search…"
        className="ml-auto w-full sm:w-80 rounded border px-3 py-2 text-sm"
      />
      {right}
      <a href="/finance/transactions" className="px-3 py-2 rounded-lg bg-[#357482] text-cyan-800 text-sm">All Transactions</a>
    </div>
  );
}
function Pager({
  page, pageCount, setPage, pageSize, setPageSize,
}: {
  page: number; pageCount: number; setPage: (n: number | ((p: number) => number)) => void;
  pageSize: number; setPageSize: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
      <span className="text-sm text-gray-600">Rows</span>
      <select
        value={pageSize}
        onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
        className="rounded border px-2 py-1 bg-white"
      >
        {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <button disabled={page === 1} onClick={() => setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
      <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
      <span className="text-sm text-gray-600">Page {page} / {Math.max(1, pageCount)}</span>
      <button disabled={page === pageCount} onClick={() => setPage((p) => p + 1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
      <button disabled={page === pageCount} onClick={() => setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
    </div>
  );
}
function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function Badge({ label, ok }: { label: string; ok?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ring-1",
        ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-gray-100 text-gray-700 ring-gray-200",
      )}
    >{label}</span>
  );
}

/* ---------------------- types ---------------------- */
// Company-wide areas and generic source link
type CompanyArea =
  | "HR/Payroll"        // Income Tax (PAYE), Pension
  | "Sales"             // VAT output (and WHT by clients if applicable)
  | "Procurement"       // WHT on supplier bills, VAT input
  | "Logistics/Customs" // Customs duty, import VAT
  | "Corporate/GL";     // Profit tax, penalties, interest

type SourceRef = {
  module: "Payroll" | "Sales" | "Purchase" | "GRN" | "Invoice" | "Journal" | "FixedAsset" | "Import";
  entityId: string;
  entityNo?: string;
};

type Status = "Assessed" | "Approved" | "Paid" | "Receipt" | "Recorded";
type Method = "Bank Transfer" | "Cheque" | "Cash";

type BaseTaxRow = {
  id: string;
  kind: "IncomeTax" | "Pension" | "VAT" | "Withholding" | "ProfitTax" | "CustomsDuty" | "Penalty";
  area: CompanyArea;
  source?: SourceRef;

  ref?: string;       // filing/assessment number
  period: string;     // YYYY-MM or YYYY
  counterparty?: string;
  baseAmount: number;
  rate?: number;      // %
  taxAmount: number;

  method?: Method;
  payRef?: string;
  receiptRef?: string;
  notes?: string;

  createdAt: string;
  dueDate?: string;
  status: Status[];
};

const has = (r: BaseTaxRow, s: Status) => r.status.includes(s);
const add = <T extends BaseTaxRow>(r: T, ...ss: Status[]): T =>
  ({ ...r, status: Array.from(new Set([...r.status, ...ss])) }) as T;

/* ---------------------- seeds ---------------------- */
function seed<K extends BaseTaxRow["kind"]>(
  kind: K,
  n = 8,
  opts?: Partial<BaseTaxRow>,
): (BaseTaxRow & { kind: K })[] {
  return Array.from({ length: n }, (_, i) => {
    const base = opts?.baseAmount ?? (10_000 + i * 3_000);
    const rate = opts?.rate ?? 15;
    const tax = opts?.taxAmount ?? Math.round(base * (rate / 100));
    const row: BaseTaxRow & { kind: K } = {
      id: `${kind.substring(0, 3).toUpperCase()}-${100 + i}`,
      kind,
      area: (opts?.area as CompanyArea) || "Corporate/GL",
      source: opts?.source,
      ref: opts?.ref,
      period: opts?.period || "2025-09",
      counterparty: opts?.counterparty || (kind === "Withholding" ? `Vendor ${i + 1}` : "ERCA"),
      baseAmount: base,
      rate,
      taxAmount: tax,
      method: opts?.method,
      payRef: opts?.payRef,
      receiptRef: opts?.receiptRef,
      notes: opts?.notes,
      createdAt: today(),
      dueDate: opts?.dueDate,
      status: ["Assessed"],
    };
    return row;
  });
}

const seedIncomeTax = () =>
  seed("IncomeTax", 6, {
    rate: 0, counterparty: "MoR", area: "HR/Payroll",
    source: { module: "Payroll", entityId: "PR-2025-09" },
    baseAmount: 0, taxAmount: 0,
  });

const seedPension = () =>
  seed("Pension", 6, {
    rate: 18, counterparty: "Pension Authority", area: "HR/Payroll",
    source: { module: "Payroll", entityId: "PR-2025-09" },
  });

const seedVAT = () =>
  seed("VAT", 8, {
    rate: 15, counterparty: "ERCA", area: "Sales",
    source: { module: "Invoice", entityId: "INV-1001", entityNo: "INV-1001" },
  });

const seedWithholding = () =>
  seed("Withholding", 7, {
    rate: 2, counterparty: "ERCA", area: "Procurement",
    source: { module: "Purchase", entityId: "BILL-2001", entityNo: "BILL-2001" },
  });

const seedProfitTax = () =>
  seed("ProfitTax", 4, {
    rate: 30, period: "2025",
    baseAmount: 1_200_000, taxAmount: 360_000,
    area: "Corporate/GL",
    source: { module: "Journal", entityId: "FY2025-CLOSE" },
  });

const seedCustoms = () =>
  seed("CustomsDuty", 5, {
    rate: 10, counterparty: "Customs", area: "Logistics/Customs",
    source: { module: "Import", entityId: "IM-4321" },
  });

const seedPenalty = () =>
  seed("Penalty", 3, {
    rate: 0, counterparty: "ERCA", taxAmount: 8_500,
    area: "Corporate/GL",
    source: { module: "Journal", entityId: "PEN-7788" },
  });

/* ---------------------- component ---------------------- */
export default function Taxes() {
  const [tab, setTab] = useState<
    "Income tax" | "Pension" | "VAT" | "Withholding" | "Profit tax" | "Custom Duty Tax" | "Penalty & Interest"
  >("VAT");

  // data per tab
  const [income, setIncome] = useState(seedIncomeTax());
  const [pension, setPension] = useState(seedPension());
  const [vat, setVAT] = useState(seedVAT());
  const [wh, setWH] = useState(seedWithholding());
  const [profit, setProfit] = useState(seedProfitTax());
  const [customs, setCustoms] = useState(seedCustoms());
  const [penInt, setPenInt] = useState(seedPenalty());

  // toolbar filters
  const [q, setQ] = useState("");
  const [period, setPeriod] = useState("2025-09");
  const [statusFilter, setStatusFilter] = useState<"" | Status>("");
  const [methodFilter, setMethodFilter] = useState<"" | Method>("");
  const areas: CompanyArea[] = ["HR/Payroll", "Sales", "Procurement", "Logistics/Customs", "Corporate/GL"];
  const [area, setArea] = useState<"" | CompanyArea>("");

  // VAT / WHT quick calculator in header
  const [calcBase, setCalcBase] = useState(10000);
  const [vatRate, setVatRate] = useState(15);
  const [whtRate, setWhtRate] = useState(2);

  // resolve current rows
  const currentAll: BaseTaxRow[] = (() => {
    switch (tab) {
      case "Income tax": return income;
      case "Pension": return pension;
      case "VAT": return vat;
      case "Withholding": return wh;
      case "Profit tax": return profit;
      case "Custom Duty Tax": return customs;
      case "Penalty & Interest": return penInt;
    }
  })();

  // KPI (active tab)
  const kpi = useMemo(() => {
    const total = currentAll.reduce((s, r) => s + r.taxAmount, 0);
    const paid = currentAll.filter((r) => has(r, "Paid")).reduce((s, r) => s + r.taxAmount, 0);
    const due = total - paid;
    return { total, paid, due };
  }, [currentAll]);

  // KPI by area (active tab)
  const byArea = useMemo(() => {
    const map = new Map<CompanyArea, number>();
    for (const r of currentAll) map.set(r.area, (map.get(r.area) || 0) + r.taxAmount);
    return Array.from(map, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [currentAll]);

  // Filtering
  function filterRows(rows: BaseTaxRow[]) {
    return rows.filter((r) => {
      if (q.trim()) {
        const hay = `${r.id} ${r.ref || ""} ${r.counterparty || ""} ${r.source?.module ?? ""} ${r.source?.entityNo ?? r.source?.entityId ?? ""}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      if (period) {
        const p = period.length === 7 ? period : period.slice(0, 4);
        if (!r.period.startsWith(p)) return false;
      }
      if (area && r.area !== area) return false;
      if (statusFilter && !r.status.includes(statusFilter)) return false;
      if (methodFilter && r.method !== methodFilter) return false;
      return true;
    });
  }
  function usePager<T>(rows: T[]) {
    const [page, setPage] = useState(1);
    const [size, setSize] = useState(20);
    useEffect(() => setPage(1), [rows]);
    const count = Math.max(1, Math.ceil(rows.length / size));
    const paged = useMemo(() => rows.slice((page - 1) * size, page * size), [rows, page, size]);
    return { page, setPage, size, setSize, count, paged };
  }

  // exports
  function exportCSV(rows: BaseTaxRow[], name: string) {
    const head = [
      "ID", "Ref", "Period", "Area", "Counterparty", "Source", "Base", "Rate%", "Tax", "Method", "PayRef", "Receipt", "Created", "Due", "Status",
    ].join(",");
    const src = (r: BaseTaxRow) => r.source ? `${r.source.module} • ${r.source.entityNo || r.source.entityId}` : "";
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [
      r.id, r.ref || "", r.period, r.area, r.counterparty || "", src(r),
      r.baseAmount, r.rate ?? "", r.taxAmount, r.method || "", r.payRef || "", r.receiptRef || "", r.createdAt, r.dueDate || "", r.status.join("|"),
    ].map(esc).join(","));
    downloadText([head, ...lines].join("\n"), `${name}_${today()}.csv`);
  }
  function exportPDF(rows: BaseTaxRow[], title: string, file: string) {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(title, 40, 40);
    // @ts-ignore
    doc.autoTable({
      head: [["ID", "Ref", "Period", "Area", "Counterparty", "Source", "Base", "Rate%", "Tax", "Method", "PayRef", "Receipt", "Created", "Due", "Status"]],
      body: rows.map((r) => [
        r.id, r.ref || "", r.period, r.area, r.counterparty || "",
        r.source ? `${r.source.module} • ${r.source.entityNo || r.source.entityId}` : "",
        fmt(r.baseAmount), r.rate ?? "", fmt(r.taxAmount), r.method || "", r.payRef || "", r.receiptRef || "", r.createdAt, r.dueDate || "", r.status.join(" → "),
      ]),
      startY: 60,
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [53, 116, 130] },
      columnStyles: { 6: { halign: "right" }, 8: { halign: "right" } },
    });
    doc.save(file);
  }

  // actions
  function mark<T extends BaseTaxRow>(rows: T[], set: (v: T[]) => void, id: string, step: Status, extra?: Partial<T>) {
    set(rows.map((r) => (r.id === id ? add(Object.assign({}, r, extra), step) : r)));
  }
  function apply(row: BaseTaxRow, fn: (rows: BaseTaxRow[], set: (v: any) => void) => void) {
    if (row.kind === "IncomeTax") fn(income as any, setIncome as any);
    if (row.kind === "Pension") fn(pension as any, setPension as any);
    if (row.kind === "VAT") fn(vat as any, setVAT as any);
    if (row.kind === "Withholding") fn(wh as any, setWH as any);
    if (row.kind === "ProfitTax") fn(profit as any, setProfit as any);
    if (row.kind === "CustomsDuty") fn(customs as any, setCustoms as any);
    if (row.kind === "Penalty") fn(penInt as any, setPenInt as any);
  }

  // detail modal
  const [open, setOpen] = useState<BaseTaxRow | null>(null);
  const [ref, setRef] = useState("");
  const [payRef, setPayRef] = useState("");
  const [recRef, setRecRef] = useState("");
  const [notes, setNotes] = useState("");

  // toolbar right
  const rightControls = (
    <div className="flex items-center gap-2">
      <input
        type="month"
        value={period.length === 7 ? period : ""}
        onChange={(e) => setPeriod(e.target.value || "")}
        className="rounded border px-2 py-2 text-sm"
      />
      <select value={area} onChange={(e) => setArea(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Area: All</option>
        {areas.map((a) => <option key={a}>{a}</option>)}
      </select>
      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Status: Any</option>
        {["Assessed", "Approved", "Paid", "Receipt", "Recorded"].map((s) => <option key={s}>{s}</option>)}
      </select>
      <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Method: Any</option>
        {["Bank Transfer", "Cheque", "Cash"].map((m) => <option key={m}>{m}</option>)}
      </select>
    </div>
  );

  // KPI header
  const header = (
    <div className="rounded-2xl bg-cyan-700 text-cyan-800 p-5">
      <div className="text-lg font-semibold">{tab} — Overview</div>
      <div className="mt-1 text-cyan-800/90 text-sm">Live snapshot</div>
      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
        <div><div className="text-cyan-800/80">Assessed Tax</div><div className="text-2xl font-bold">ETB {fmt(kpi.total)}</div></div>
        <div><div className="text-cyan-800/80">Paid</div><div className="text-2xl font-bold">ETB {fmt(kpi.paid)}</div></div>
        <div><div className="text-cyan-800/80">Outstanding</div><div className="text-2xl font-bold">ETB {fmt(kpi.due)}</div></div>
        <div className="hidden md:block"><div className="text-cyan-800/80">Records</div><div className="text-2xl font-bold">{currentAll.length}</div></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {byArea.map((a) => (
          <span key={a.name} className="px-2.5 py-1 rounded-full text-xs bg-white/15">
            {a.name}: <b>ETB {fmt(a.value)}</b>
          </span>
        ))}
      </div>

      {(tab === "VAT" || tab === "Withholding") && (
        <div className="mt-4 grid sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-cyan-800/80 text-xs mb-1">Base Amount</div>
            <input
              type="number"
              value={calcBase}
              onChange={(e) => setCalcBase(Number(e.target.value || 0))}
              className="w-full rounded px-2 py-1 bg-white/90 text-black"
            />
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-cyan-800/80 text-xs mb-1">{tab} Rate (%)</div>
            <input
              type="number"
              value={tab === "VAT" ? vatRate : whtRate}
              onChange={(e) => (tab === "VAT" ? setVatRate(Number(e.target.value || 0)) : setWhtRate(Number(e.target.value || 0)))}
              className="w-full rounded px-2 py-1 bg-white/90 text-black"
            />
          </div>
            <div className="rounded-xl bg-white/10 p-3">
              <div className="text-cyan-800/80 text-xs mb-1">Calculated Tax</div>
              <div className="text-xl font-semibold">ETB {
                fmt(Math.round(calcBase * ((tab === "VAT" ? vatRate : whtRate) / 100)))
              }</div>
            </div>
        </div>
      )}
    </div>
  );

  // table renderer
  function renderTab(rows: BaseTaxRow[],  _set: React.Dispatch<React.SetStateAction<any>>, name: string) {
    const filtered = filterRows(rows);
    const { page, setPage, size, setSize, count, paged } = usePager(filtered);
    
    return (
      <div className="bg-white rounded-xl border">
        <div className="flex items-center gap-2 p-3 border-b">
          <button onClick={() => exportCSV(filtered, name.toLowerCase().replace(/\s+/g, "_"))}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
          <button onClick={() => exportPDF(filtered, `${name} — Register`, `${name.toLowerCase().replace(/\s+/g, "_")}.pdf`)}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Ref</th>
                <th className="p-3">Period</th>
                <th className="p-3">Area</th>
                <th className="p-3">Counterparty</th>
                <th className="p-3">Source</th>
                <th className="p-3 text-right">Base</th>
                <th className="p-3 text-right">Rate %</th>
                <th className="p-3 text-right">Tax</th>
                <th className="p-3">Method</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((r) => (
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.ref || "—"}</td>
                  <td className="p-3">{r.period}</td>
                  <td className="p-3">{r.area}</td>
                  <td className="p-3">{r.counterparty || "—"}</td>
                  <td className="p-3">{r.source ? `${r.source.module} • ${r.source.entityNo || r.source.entityId}` : "—"}</td>
                  <td className="p-3 text-right">ETB {fmt(r.baseAmount)}</td>
                  <td className="p-3 text-right">{r.rate ?? "—"}</td>
                  <td className="p-3 text-right">ETB {fmt(r.taxAmount)}</td>
                  <td className="p-3">{r.method || "—"}</td>
                  <td className="p-3 space-x-1">
                    <Badge label="Assessed" ok={has(r, "Assessed")} />
                    <Badge label="Approved" ok={has(r, "Approved")} />
                    <Badge label="Paid" ok={has(r, "Paid")} />
                    <Badge label="Receipt" ok={has(r, "Receipt")} />
                    <Badge label="Recorded" ok={has(r, "Recorded")} />
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => { setOpen(r); setRef(r.ref || ""); setPayRef(r.payRef || ""); setRecRef(r.receiptRef || ""); setNotes(r.notes || ""); }}
                      className="px-3 py-1.5 rounded bg-[var(--btn)] text-cyan-800"
                      style={{ ["--btn" as any]: AMCO }}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr><td className="p-6 text-center text-gray-500" colSpan={12}>No records</td></tr>
              )}
            </tbody>
            <tfoot>
              {(() => {
                const sums = filtered.reduce((a, r) => { a.base += r.baseAmount; a.tax += r.taxAmount; return a; }, { base: 0, tax: 0 });
                return (
                  <tr className="bg-gray-50 font-medium border-t">
                    <td className="p-3" colSpan={6}>Totals (filtered)</td>
                    <td className="p-3 text-right">ETB {fmt(sums.base)}</td>
                    <td className="p-3 text-right">—</td>
                    <td className="p-3 text-right">ETB {fmt(sums.tax)}</td>
                    <td className="p-3" colSpan={3}></td>
                  </tr>
                );
              })()}
            </tfoot>
          </table>
        </div>

        <Pager page={page} pageCount={count} setPage={setPage} pageSize={size} setPageSize={setSize} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toolbar title="Taxes & Government Fees" search={q} setSearch={setQ} right={rightControls} />

      {header}

      <div className="flex flex-wrap gap-2">
        {(["Income tax", "Pension", "VAT", "Withholding", "Profit tax", "Custom Duty Tax", "Penalty & Interest"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx("px-4 py-2 rounded-lg text-sm", tab === t ? "bg-[#357482] text-cyan-800" : "bg-gray-200 text-gray-800")}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Income tax" && renderTab(income, setIncome, "Income Tax")}
      {tab === "Pension" && renderTab(pension, setPension, "Pension")}
      {tab === "VAT" && renderTab(vat, setVAT, "VAT")}
      {tab === "Withholding" && renderTab(wh, setWH, "Withholding")}
      {tab === "Profit tax" && renderTab(profit, setProfit, "Profit Tax")}
      {tab === "Custom Duty Tax" && renderTab(customs, setCustoms, "Custom Duty Tax")}
      {tab === "Penalty & Interest" && renderTab(penInt, setPenInt, "Penalty & Interest")}

      {/* Detail modal */}
      {open && (
        <div className="fixed inset-0 bg-black/30 grid place-items-center z-50">
          <div className="w-[min(860px,95vw)] rounded-2xl bg-white shadow-xl">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div className="font-semibold">{tab} • {open.id}</div>
              <button onClick={() => setOpen(null)} className="px-3 py-1.5 rounded bg-gray-200 hover:bg-gray-300 text-sm">Close</button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="grid md:grid-cols-2 gap-3">
                <Info k="Ref / Filing No." v={open.ref || "—"} />
                <Info k="Period" v={open.period} />
                <Info k="Area" v={open.area} />
                <Info k="Counterparty" v={open.counterparty || "—"} />
                <Info k="Source"
                      v={open.source ? `${open.source.module} • ${open.source.entityNo || open.source.entityId}` : "—"} />
                <Info k="Base Amount" v={`ETB ${fmt(open.baseAmount)}`} />
                <Info k="Rate (%)" v={`${open.rate ?? "—"}`} />
                <Info k="Tax Amount" v={`ETB ${fmt(open.taxAmount)}`} />
                <Info k="Status" v={open.status.join(" → ")} />
              </div>

              <div className="rounded-xl border p-4 bg-gray-50 space-y-3">
                <div className="font-medium text-gray-800">Actions</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { apply(open, (rows, set) => mark(rows, set, open.id, "Assessed", { ref: ref || open.ref, notes })); }}
                    className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800"
                  >Assessed</button>

                  <button
                    onClick={() => { apply(open, (rows, set) => mark(rows, set, open.id, "Approved")); }}
                    className="px-3 py-2 rounded-lg text-sm bg-blue-600 text-cyan-800"
                  >Approve</button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => { apply(open, (rows, set) => mark(rows, set, open.id, "Paid", { method: open.method || "Bank Transfer", payRef: payRef || open.payRef })); }}
                      className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800"
                    >Mark Paid</button>
                    <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Payment ref"
                           className="rounded border px-2 py-1 text-sm bg-white" />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => { apply(open, (rows, set) => mark(rows, set, open.id, "Receipt", { receiptRef: recRef || open.receiptRef })); }}
                      className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800"
                    >Receipt</button>
                    <input value={recRef} onChange={(e) => setRecRef(e.target.value)} placeholder="Receipt ref"
                           className="rounded border px-2 py-1 text-sm bg-white" />
                  </div>

                  <button
                    onClick={() => { apply(open, (rows, set) => mark(rows, set, open.id, "Recorded", { ref: ref || open.ref, notes })); }}
                    className="px-3 py-2 rounded-lg text-sm bg-[var(--btn)] text-cyan-800"
                    style={{ ["--btn" as any]: AMCO }}
                  >Record</button>
                </div>
              </div>

              <div className="rounded-xl border p-4 bg-white space-y-3">
                <div className="font-medium text-gray-800">Details</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Filing / Reference No."
                         className="rounded border px-3 py-2 text-sm" />
                  <select
                    value={open.method || ""}
                    onChange={(e) => {
                      apply(open, (rows, set) => set(rows.map((r: any) => r.id === open.id ? ({ ...r, method: e.target.value as Method }) : r)));
                    }}
                    className="rounded border px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Method</option>
                    {["Bank Transfer", "Cheque", "Cash"].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </div>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / declarations / penalties rationale"
                          className="w-full rounded border px-3 py-2 text-sm min-h-[80px]" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* small info cell */
function Info({ k, v }: { k: string; v: string }) {
  return <div><div className="text-xs text-gray-500">{k}</div><div className="font-medium break-all">{v}</div></div>;
}
