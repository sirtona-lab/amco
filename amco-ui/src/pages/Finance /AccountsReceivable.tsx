// src/pages/Finance/Receivables.tsx
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";

/* ---------- tiny helpers (inline so file is drop-in) ---------- */
const fmt = (n: number) => Number(n || 0).toLocaleString("en-ET");
const today = () => new Date().toISOString().slice(0,10);
const COLORS = ["#357482", "#60a5fa", "#34d399", "#fbbf24", "#f97316", "#ef4444"];
function Toolbar({ title, search, setSearch, right }:{
  title: string; search: string; setSearch: (v: string) => void; right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={()=>history.back()} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">← Back</button>
      <h2 className="text-xl font-semibold ml-1">{title}</h2>
      <input
        value={search}
        onChange={e=>setSearch(e.target.value)}
        placeholder="Search…"
        className="ml-auto w-full sm:w-80 rounded border px-3 py-2 text-sm"
      />
      {right}
      <a href="/finance/transactions" className="px-3 py-2 rounded-lg bg-[#357482] text-cyan-800 text-sm">All Transactions</a>
    </div>
  );
}
function Pager({page,pageCount,setPage,pageSize,setPageSize}:{page:number;pageCount:number;setPage:(n:number|((p:number)=>number))=>void;pageSize:number;setPageSize:(n:number)=>void}) {
  return (
    <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
      <span className="text-sm text-gray-600">Rows</span>
      <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white">
        {[10,20,50,100].map(n=> <option key={n} value={n}>{n}</option>)}
      </select>
      <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
      <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
      <span className="text-sm text-gray-600">Page {page} / {Math.max(1,pageCount)}</span>
      <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
      <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
    </div>
  );
}
function Badge({ label, ok }:{label:string; ok?:boolean}) {
  return (
    <span className={clsx(
      "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ring-1",
      ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-gray-100 text-gray-700 ring-gray-200"
    )}>{label}</span>
  );
}
function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Types + seeds ---------- */
type Method = "Bank Transfer" | "Cheque" | "Cash";
type BaseStatus =
  | "Prepared"      // payment letter/guarantee prepared
  | "FollowUp"      // follow-up sent/tracked
  | "ClientConfirmed"
  | "ReceiptIssued"
  | "Recorded";     // recorded contract/retention/period

type BaseRow = {
  id: string;
  client: string;
  project?: string;
  amount: number;
  method?: Method;
  payRef?: string;
  receiptRef?: string;
  notes?: string;
  createdAt: string;
  dueDate?: string;
  status: BaseStatus[];
};

type AdvRow = BaseRow & {
  kind: "Advance";
  guaranteeNo?: string;
  contractPeriod?: string; // e.g., "2025-01 to 2025-06"
};

type FinalRow = BaseRow & {
  kind: "Final";
  retentionPeriod?: string; // stored as info
  informedBy?: string;      // D/CEO Ops email
};

type RetRow = BaseRow & {
  kind: "Retention";
  defects?: "Yes" | "No";
};

const has = (r: BaseRow, s: BaseStatus) => r.status.includes(s);
const add = <T extends BaseRow>(r: T, ...ss: BaseStatus[]): T =>
  ({ ...r, status: Array.from(new Set([...r.status, ...ss])) }) as T;

function seedAdvance(): AdvRow[] {
  return [
    { id:"ADV-0001", kind:"Advance", client:"Client A", project:"Road A1", amount:120000, createdAt:"2025-09-10", status:["Prepared"], guaranteeNo:"G-123", contractPeriod:"2025-09 to 2026-02" },
    { id:"ADV-0002", kind:"Advance", client:"Client B", project:"Bridge B4", amount:80000, createdAt:"2025-09-12", status:["Prepared"] },
  ];
}
function seedFinal(): FinalRow[] {
  return [
    { id:"FIN-0008", kind:"Final", client:"Client A", project:"Road A1", amount:210000, createdAt:"2025-09-15", status:["Prepared"], informedBy:"ops.deputy@amco.com", retentionPeriod:"90 days" },
  ];
}
function seedRetention(): RetRow[] {
  return [
    { id:"RET-0021", kind:"Retention", client:"Client C", project:"Warehouse C2", amount:45000, createdAt:"2025-09-05", status:["Prepared"], defects:"No" },
    { id:"RET-0022", kind:"Retention", client:"Client A", project:"Road A1", amount:38000, createdAt:"2025-09-07", status:["Prepared"], defects:"Yes" },
  ];
}

/* ---------- Component ---------- */
export default function Receivables() {
  const [tab, setTab] = useState<"Advance"|"Final"|"Retention">("Advance");

  // data
  const [adv, setAdv] = useState<AdvRow[]>(seedAdvance());
  const [fin, setFin] = useState<FinalRow[]>(seedFinal());
  const [ret, setRet] = useState<RetRow[]>(seedRetention());

  // toolbar & filters
  const [q, setQ] = useState("");
  const [client, setClient] = useState("");
  const [statusFilter, setStatusFilter] = useState<""|BaseStatus>("");
  const [methodFilter, setMethodFilter] = useState<""|Method>("");

  // derived for dashboard
  const all = [...adv, ...fin, ...ret];
  const kpi = useMemo(() => {
    const total = all.reduce((s,r)=>s+r.amount, 0);
    const collected = all.filter(r=>has(r,"ReceiptIssued")).reduce((s,r)=>s+r.amount, 0);
    const following = all.filter(r=>has(r,"FollowUp") && !has(r,"ReceiptIssued")).length;
    return { total, collected, outstanding: total - collected, following };
  }, [all]);

  const byKind = useMemo(() => ([
    { name:"Advance", value: adv.reduce((s,r)=>s+r.amount,0) },
    { name:"Final", value: fin.reduce((s,r)=>s+r.amount,0) },
    { name:"Retention", value: ret.reduce((s,r)=>s+r.amount,0) },
  ]), [adv,fin,ret]);

  const byClient = useMemo(()=>{
    const map = new Map<string, number>();
    for (const r of all) map.set(r.client, (map.get(r.client)||0)+r.amount);
    return Array.from(map, ([name,value])=>({name,value})).slice(0,8);
  }, [all]);

  // search/filter per tab
  function filterRows<T extends BaseRow>(rows: T[]) {
    return rows.filter(r=>{
      if (q.trim()) {
        const hay = `${r.id} ${r.client} ${r.project || ""} ${r.payRef || ""} ${r.receiptRef || ""}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      if (client && r.client !== client) return false;
      if (statusFilter && !r.status.includes(statusFilter)) return false;
      if (methodFilter && r.method !== methodFilter) return false;
      return true;
    });
  }

  // pagination hooks
  function usePager<T>(rows: T[]) {
    const [page,setPage]=useState(1);
    const [size,setSize]=useState(10);
    useEffect(()=>setPage(1),[rows]); // reset on filter change
    const count=Math.max(1,Math.ceil(rows.length/size));
    const paged=useMemo(()=>rows.slice((page-1)*size,page*size),[rows,page,size]);
    return { page, setPage, size, setSize, count, paged };
  }

  // exports
  function exportCSV(rows: BaseRow[], name: string) {
    const header = ["Ref","Client","Project","Amount","Method","PayRef","ReceiptRef","Created","Due","Status"].join(",");
    const esc = (v:any)=>`"${String(v??"").replace(/"/g,'""')}"`;
    const lines = rows.map(r => [
      r.id,r.client,(r as any).project||"",r.amount,r.method||"",r.payRef||"",r.receiptRef||"",r.createdAt,r.dueDate||"",r.status.join("|")
    ].map(esc).join(","));
    downloadText([header,...lines].join("\n"), `${name}_${today()}.csv`);
  }
  function exportPDF(rows: BaseRow[], title: string, file: string) {
    const doc = new jsPDF({ orientation:"landscape", unit:"pt", format:"a4" });
    doc.setFont("helvetica","bold"); doc.setFontSize(14);
    doc.text(title, 40, 40);
    // @ts-ignore
    doc.autoTable({
      head: [["Ref","Client","Project","Amount","Method","PayRef","ReceiptRef","Created","Due","Status"]],
      body: rows.map(r => [
        r.id,r.client,(r as any).project||"",fmt(r.amount),r.method||"",r.payRef||"",r.receiptRef||"",r.createdAt,r.dueDate||"",r.status.join(" → ")
      ]),
      startY: 60, styles:{fontSize:9, cellPadding:6}, headStyles:{ fillColor:[53,116,130] },
      columnStyles: { 3:{halign:"right"} }
    });
    doc.save(file);
  }

  // actions (shared)
  function doFollowUp<T extends BaseRow>(rows: T[], set: (v: T[])=>void, id: string) {
    set(rows.map(r => r.id===id ? add(r, "FollowUp") : r));
  }
  function confirm<T extends BaseRow>(rows: T[], set: (v: T[])=>void, id: string) {
    set(rows.map(r => r.id===id ? add(r, "ClientConfirmed") : r));
  }
  function issueReceipt<T extends BaseRow>(rows: T[], set: (v: T[])=>void, id: string, receiptRef: string) {
    set(rows.map(r => r.id===id ? add({ ...r, receiptRef }, "ReceiptIssued") : r));
  }
  function record<T extends BaseRow>(rows: T[], set: (v: T[])=>void, id: string) {
    set(rows.map(r => r.id===id ? add(r, "Recorded") : r));
  }

  // detail modal
  const [open, setOpen] = useState<BaseRow | null>(null);
  const [payRef, setPayRef] = useState("");
  const [recRef, setRecRef] = useState("");
  const [note, setNote] = useState("");

  // toolbar right controls
  const uniqueClients = Array.from(new Set(all.map(r=>r.client)));
  const rightControls = (
    <div className="flex items-center gap-2">
      <select value={client} onChange={e=>setClient(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Client: Any</option>
        {uniqueClients.map(c => <option key={c}>{c}</option>)}
      </select>
      <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Status: Any</option>
        {["Prepared","FollowUp","ClientConfirmed","ReceiptIssued","Recorded"].map(s => <option key={s}>{s}</option>)}
      </select>
      <select value={methodFilter} onChange={e=>setMethodFilter(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
        <option value="">Method: Any</option>
        {["Bank Transfer","Cheque","Cash"].map(m => <option key={m}>{m}</option>)}
      </select>
    </div>
  );

  // dashboard tiles + charts
  const header = (
    <div className="rounded-2xl bg-cyan-700 text-cyan-800 p-5">
      <div className="text-lg font-semibold">Receivables Overview</div>
      <div className="mt-1 text-cyan-800/90 text-sm">Live snapshot</div>
      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
        <div><div className="text-cyan-800/80">Total</div><div className="text-2xl font-bold">ETB {fmt(kpi.total)}</div></div>
        <div><div className="text-cyan-800/80">Collected</div><div className="text-2xl font-bold">ETB {fmt(kpi.collected)}</div></div>
        <div><div className="text-cyan-800/80">Outstanding</div><div className="text-2xl font-bold">ETB {fmt(kpi.outstanding)}</div></div>
        <div><div className="text-cyan-800/80">Active Follow-ups</div><div className="text-2xl font-bold">{kpi.following}</div></div>
      </div>
      <div className="mt-4 grid md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white/10 p-3">
          <div className="text-xs text-cyan-800/80 mb-2">By Type</div>
          <div className="h-40">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={byKind} dataKey="value" nameKey="name" outerRadius={70}>
                  {byKind.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl bg-white/10 p-3">
          <div className="text-xs text-cyan-800/80 mb-2">Top Clients</div>
          <div className="h-40">
            <ResponsiveContainer>
              <BarChart data={byClient}>
              {byClient.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                <XAxis dataKey="name" hide />
                <YAxis hide />
                <Tooltip />
                <Bar dataKey="value" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <Toolbar title="Receivables (Revenue)" search={q} setSearch={setQ} right={rightControls} />

      {header}

      <div className="flex gap-2">
        {(["Advance","Final","Retention"] as const).map(t=>(
          <button key={t} onClick={()=>setTab(t)}
            className={clsx("px-4 py-2 rounded-lg text-sm",
              tab===t ? "bg-[#357482] text-cyan-800" : "bg-gray-200 text-gray-800")}>
            {t} Collection
          </button>
        ))}
      </div>

      {/* ---- Advance ---- */}
      {tab==="Advance" && (() => {
        const rows = filterRows(adv);
        const {page,setPage,size,setSize,count,paged} = usePager(rows);
        return (
          <>
            <div className="bg-white rounded-xl border">
              <div className="flex items-center gap-2 p-3 border-b">
                <button onClick={()=>exportCSV(rows,"advance")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
                <button onClick={()=>exportPDF(rows,"Advance Collection","advance.pdf")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
              </div>
              <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-100 sticky top-0 z-10">
                    <tr>
                      <th className="p-3">Ref</th>
                      <th className="p-3">Client</th>
                      <th className="p-3">Project</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3">Guarantee</th>
                      <th className="p-3">Contract Period</th>
                      <th className="p-3">Created</th>
                      <th className="p-3">Method</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map(r=>(
                      <tr key={r.id} className="border-t hover:bg-gray-50">
                        <td className="p-3 font-medium">{r.id}</td>
                        <td className="p-3">{r.client}</td>
                        <td className="p-3">{r.project}</td>
                        <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                        <td className="p-3">{r.guaranteeNo || "—"}</td>
                        <td className="p-3">{r.contractPeriod || "—"}</td>
                        <td className="p-3">{r.createdAt}</td>
                        <td className="p-3">{r.method || "—"}</td>
                        <td className="p-3 space-x-1">
                          <Badge label="Prepared" ok={has(r,"Prepared")} />
                          <Badge label="Follow-up" ok={has(r,"FollowUp")} />
                          <Badge label="Confirmed" ok={has(r,"ClientConfirmed")} />
                          <Badge label="Receipt" ok={has(r,"ReceiptIssued")} />
                          <Badge label="Recorded" ok={has(r,"Recorded")} />
                        </td>
                        <td className="p-3 text-right">
                          <button onClick={()=>{setOpen(r); setPayRef(r.payRef||""); setRecRef(r.receiptRef||""); setNote(r.notes||"");}}
                                  className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                        </td>
                      </tr>
                    ))}
                    {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={10}>No records</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pager page={page} pageCount={count} setPage={setPage} pageSize={size} setPageSize={setSize} />
            </div>
          </>
        );
      })()}

      {/* ---- Final Work Complete ---- */}
      {tab==="Final" && (() => {
        const rows = filterRows(fin);
        const {page,setPage,size,setSize,count,paged} = usePager(rows);
        return (
          <div className="bg-white rounded-xl border">
            <div className="flex items-center gap-2 p-3 border-b">
              <button onClick={()=>exportCSV(rows,"final")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
              <button onClick={()=>exportPDF(rows,"Final Work Complete Collection","final.pdf")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th>
                    <th className="p-3">Client</th>
                    <th className="p-3">Project</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Informed By</th>
                    <th className="p-3">Retention Period</th>
                    <th className="p-3">Created</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{r.id}</td>
                      <td className="p-3">{r.client}</td>
                      <td className="p-3">{r.project}</td>
                      <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                      <td className="p-3">{r.informedBy || "D/CEO Ops"}</td>
                      <td className="p-3">{r.retentionPeriod || "—"}</td>
                      <td className="p-3">{r.createdAt}</td>
                      <td className="p-3">{r.method || "—"}</td>
                      <td className="p-3 space-x-1">
                        <Badge label="Prepared" ok={has(r,"Prepared")} />
                        <Badge label="Follow-up" ok={has(r,"FollowUp")} />
                        <Badge label="Confirmed" ok={has(r,"ClientConfirmed")} />
                        <Badge label="Receipt" ok={has(r,"ReceiptIssued")} />
                        <Badge label="Recorded" ok={has(r,"Recorded")} />
                      </td>
                      <td className="p-3 text-right">
                        <button onClick={()=>{setOpen(r); setPayRef(r.payRef||""); setRecRef(r.receiptRef||""); setNote(r.notes||"");}}
                                className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                      </td>
                    </tr>
                  ))}
                  {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={10}>No records</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={page} pageCount={count} setPage={setPage} pageSize={size} setPageSize={setSize} />
          </div>
        );
      })()}

      {/* ---- Retention ---- */}
      {tab==="Retention" && (() => {
        const rows = filterRows(ret);
        const {page,setPage,size,setSize,count,paged} = usePager(rows);
        return (
          <div className="bg-white rounded-xl border">
            <div className="flex items-center gap-2 p-3 border-b">
              <button onClick={()=>exportCSV(rows,"retention")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
              <button onClick={()=>exportPDF(rows,"Retention Collection","retention.pdf")} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th>
                    <th className="p-3">Client</th>
                    <th className="p-3">Project</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Defects</th>
                    <th className="p-3">Created</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{r.id}</td>
                      <td className="p-3">{r.client}</td>
                      <td className="p-3">{r.project}</td>
                      <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                      <td className="p-3">{r.defects || "No"}</td>
                      <td className="p-3">{r.createdAt}</td>
                      <td className="p-3">{r.method || "—"}</td>
                      <td className="p-3 space-x-1">
                        <Badge label="Prepared" ok={has(r,"Prepared")} />
                        <Badge label="Follow-up" ok={has(r,"FollowUp")} />
                        <Badge label="Confirmed" ok={has(r,"ClientConfirmed")} />
                        <Badge label="Receipt" ok={has(r,"ReceiptIssued")} />
                        <Badge label="Recorded" ok={has(r,"Recorded")} />
                      </td>
                      <td className="p-3 text-right">
                        <button onClick={()=>{setOpen(r); setPayRef(r.payRef||""); setRecRef(r.receiptRef||""); setNote(r.notes||"");}}
                                className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                      </td>
                    </tr>
                  ))}
                  {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={9}>No records</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={page} pageCount={count} setPage={setPage} pageSize={size} setPageSize={setSize} />
          </div>
        );
      })()}

      {/* Detail modal */}
      {open && (
        <div className="fixed inset-0 bg-black/30 grid place-items-center z-50">
          <div className="w-[min(780px,95vw)] rounded-2xl bg-white shadow-xl">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div className="font-semibold">Receivable • {open.id}</div>
              <button onClick={()=>setOpen(null)} className="px-3 py-1.5 rounded bg-gray-200 hover:bg-gray-300 text-sm">Close</button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="grid sm:grid-cols-2 gap-3">
                <Info k="Client" v={open.client} />
                <Info k="Project" v={(open as any).project || "—"} />
                <Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
                <Info k="Created" v={open.createdAt} />
                <Info k="Status" v={open.status.join(" → ") || "Prepared"} />
              </div>

              <div className="rounded-xl border p-4 bg-gray-50 space-y-3">
                <div className="font-medium text-gray-800">Actions</div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={()=>{
                      // mark prepared is already default; but keep idempotent
                      const apply = (arr:any,set:any)=>set(arr.map((r:any)=>r.id===open.id?add(r,"Prepared"):r));
                      if ((open as any).kind==="Advance") apply(adv,setAdv);
                      if ((open as any).kind==="Final")   apply(fin,setFin);
                      if ((open as any).kind==="Retention")apply(ret,setRet);
                    }} className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Prepared</button>

                  <button onClick={()=>{
                      const apply = (arr:any,set:any)=>doFollowUp(arr,set,open.id);
                      if ((open as any).kind==="Advance") apply(adv,setAdv);
                      if ((open as any).kind==="Final")   apply(fin,setFin);
                      if ((open as any).kind==="Retention")apply(ret,setRet);
                    }} className="px-3 py-2 rounded-lg text-sm bg-blue-600 text-cyan-800">Follow-up</button>

                  <button onClick={()=>{
                      const apply = (arr:any,set:any)=>confirm(arr,set,open.id);
                      if ((open as any).kind==="Advance") apply(adv,setAdv);
                      if ((open as any).kind==="Final")   apply(fin,setFin);
                      if ((open as any).kind==="Retention")apply(ret,setRet);
                    }} className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Client Confirmed</button>

                  <div className="flex items-center gap-2">
                    <button onClick={()=>{
                        const apply = (arr:any,set:any)=>issueReceipt(arr,set,open.id, recRef || `REC-${Date.now()}`);
                        if ((open as any).kind==="Advance") apply(adv,setAdv);
                        if ((open as any).kind==="Final")   apply(fin,setFin);
                        if ((open as any).kind==="Retention")apply(ret,setRet);
                      }} className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Issue Receipt</button>
                    <input value={recRef} onChange={e=>setRecRef(e.target.value)} placeholder="Receipt ref"
                      className="rounded border px-2 py-1 text-sm bg-white" />
                  </div>

                  <button onClick={()=>{
                      const apply = (arr:any,set:any)=>record(arr,set,open.id);
                      if ((open as any).kind==="Advance") apply(adv,setAdv);
                      if ((open as any).kind==="Final")   apply(fin,setFin);
                      if ((open as any).kind==="Retention")apply(ret,setRet);
                    }} className="px-3 py-2 rounded-lg text-sm bg-[#357482] text-cyan-800">Record Contract/Retention</button>
                </div>
              </div>

              <div className="rounded-xl border p-4 bg-white space-y-3">
                <div className="font-medium text-gray-800">Payment & Notes</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <input value={payRef} onChange={e=>setPayRef(e.target.value)} placeholder="Payment reference"
                         className="rounded border px-3 py-2 text-sm" />
                  <select value={open.method || ""} onChange={e=>{
                    const upd = (arr:any,set:any)=>set(arr.map((r:any)=>r.id===open.id?{...r, method:e.target.value as Method, payRef:payRef || r.payRef}:r));
                    if ((open as any).kind==="Advance") upd(adv,setAdv);
                    if ((open as any).kind==="Final")   upd(fin,setFin);
                    if ((open as any).kind==="Retention")upd(ret,setRet);
                  }} className="rounded border px-3 py-2 text-sm bg-white">
                    <option value="">Method</option>
                    {["Bank Transfer","Cheque","Cash"].map(m=><option key={m}>{m}</option>)}
                  </select>
                </div>
                <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Follow-up log / remarks"
                          className="w-full rounded border px-3 py-2 text-sm min-h-[80px]" />
                <div className="text-xs text-gray-500">
                  Tip: keep brief follow-up history (dates, who you spoke to, promises, next action).
                </div>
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
  return <div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>;
}
