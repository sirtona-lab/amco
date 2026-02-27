import { useEffect, useMemo, useState } from "react";
import { FinanceToolbar, fmt, today } from "./_ui";
import { jsPDF } from "jspdf";
import "jspdf-autotable";

/** Generic transaction shape for demo aggregation */
type TxType = "Subcontractor" | "CreditVendor" | "LoanRepayment" | "Utility" | "Recurring";
type Method = "Cash" | "Bank Transfer" | "Cheque" | "Credit";

type Tx = {
  id: string;
  type: TxType;
  ref: string;            // e.g., SC-001, AP-0002, LR-0001, UT-0001...
  party: string;          // subcontractor/vendor/institution
  amount: number;
  date: string;           // YYYY-MM-DD
  method?: Method;
  status: string;         // Paid / Approved / etc.
};

/** Mock combined data (replace with API later) */
const seed: Tx[] = [
  { id:"T-001", type:"Subcontractor", ref:"SC-0001", party:"ABC Concrete", amount:225000, date:"2025-09-18", method:"Cheque", status:"Paid" },
  { id:"T-002", type:"CreditVendor", ref:"AP-0001", party:"Furniture Market", amount:45000, date:"2025-09-18", method:"Bank Transfer", status:"Paid" },
  { id:"T-003", type:"LoanRepayment", ref:"LR-0001", party:"Abyssinia Bank", amount:100000, date:"2025-09-18", method:"Bank Transfer", status:"Paid" },
  { id:"T-004", type:"Utility", ref:"UT-0001", party:"EEU", amount:12000, date:"2025-09-17", method:"Bank Transfer", status:"Paid" },
  { id:"T-005", type:"Recurring", ref:"RB-0001", party:"Office Landlord", amount:120000, date:"2025-09-16", method:"Bank Transfer", status:"Paid" },
];

export default function Transactions(){
  const [rows] = useState<Tx[]>(seed);

  // filters
  const [q, setQ] = useState("");
  const [type, setType] = useState<"" | TxType>("");
  const [method, setMethod] = useState<"" | Method>("");
  const [dateFrom, setDateFrom] = useState<string | undefined>();
  const [dateTo, setDateTo] = useState<string | undefined>();
  const [min, setMin] = useState<number | "">("");
  const [max, setMax] = useState<number | "">("");

  // pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(()=>{ setPage(1); }, [q, type, method, dateFrom, dateTo, min, max]);

  const filtered = useMemo(()=> rows.filter(r => {
    const s = q.trim().toLowerCase();
    if (s) {
      const hay = `${r.id} ${r.type} ${r.ref} ${r.party} ${r.status}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    if (type && r.type !== type) return false;
    if (method && r.method !== method) return false;
    if (dateFrom && r.date < dateFrom) return false;
    if (dateTo && r.date > dateTo) return false;
    if (min !== "" && r.amount < Number(min)) return false;
    if (max !== "" && r.amount > Number(max)) return false;
    return true;
  }), [rows, q, type, method, dateFrom, dateTo, min, max]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = useMemo(()=> filtered.slice((page-1)*pageSize, page*pageSize), [filtered, page, pageSize]);

  /* CSV */
  function exportCSV(list: Tx[]){
    const header = ["ID","Type","Ref","Party","Amount","Date","Method","Status"].join(",");
    const escape = (v:any)=>`"${String(v ?? "").replace(/"/g,'""')}"`;
    const lines = list.map(r=>[
      r.id, r.type, r.ref, r.party, r.amount, r.date, r.method ?? "", r.status
    ].map(escape).join(","));
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type:"text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `transactions_${today()}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  /* PDF (jsPDF) */
  function exportPDF(list: Tx[]){
    const doc = new jsPDF({ orientation:"landscape", unit:"pt", format:"a4" });
    doc.setFont("helvetica","bold"); doc.setFontSize(14);
    doc.text(`All Transactions — ${today()}`, 40, 40);
    // @ts-ignore
    doc.autoTable({
      head: [["ID","Type","Ref","Party","Amount (ETB)","Date","Method","Status"]],
      body: list.map(r=>[
        r.id, r.type, r.ref, r.party, r.amount.toLocaleString("en-ET"), r.date, r.method ?? "", r.status
      ]),
      startY: 60,
      styles: { fontSize: 9, cellPadding: 6, overflow: "linebreak" },
      headStyles: { fillColor: [53,116,130] },
      columnStyles: {
        0:{cellWidth:70},1:{cellWidth:110},2:{cellWidth:90},
        3:{cellWidth:200},4:{cellWidth:120, halign:"right"},
        5:{cellWidth:90},6:{cellWidth:110},7:{cellWidth:110}
      }
    });
    doc.save(`transactions_${today()}.pdf`);
  }

  return (
    <div className="space-y-6">
      <FinanceToolbar title="All Transactions" search={q} setSearch={setQ} />

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <div className="grid lg:grid-cols-6 md:grid-cols-3 grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-gray-500">Type</label>
            <select value={type} onChange={e=>setType(e.target.value as any)} className="w-full rounded border px-3 py-2 bg-white">
              <option value="">Any</option>
              {(["Subcontractor","CreditVendor","LoanRepayment","Utility","Recurring"] as TxType[]).map(t=>
                <option key={t} value={t}>{t}</option>
              )}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">Method</label>
            <select value={method} onChange={e=>setMethod(e.target.value as any)} className="w-full rounded border px-3 py-2 bg-white">
              <option value="">Any</option>
              {["Cash","Bank Transfer","Cheque","Credit"].map(m=><option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">From</label>
            <input type="date" value={dateFrom || ""} onChange={e=>setDateFrom(e.target.value || undefined)}
                   className="w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-gray-500">To</label>
            <input type="date" value={dateTo || ""} onChange={e=>setDateTo(e.target.value || undefined)}
                   className="w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-gray-500">Min Amount</label>
            <input type="number" value={min as number | ""} onChange={e=>setMin(e.target.value===""?"":Number(e.target.value))}
                   className="w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-gray-500">Max Amount</label>
            <input type="number" value={max as number | ""} onChange={e=>setMax(e.target.value===""?"":Number(e.target.value))}
                   className="w-full rounded border px-3 py-2" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={()=>exportCSV(filtered)} className="px-3 py-2 rounded bg-gray-200 hover:bg-gray-300 text-sm">
            Export CSV (filtered)
          </button>
          <button onClick={()=>exportPDF(filtered)} className="px-3 py-2 rounded bg-gray-200 hover:bg-gray-300 text-sm">
            Export PDF (filtered)
          </button>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-gray-600">Rows / page</span>
            <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}}
                    className="rounded border px-2 py-1 bg-white">
              {[10,20,50,100].map(n=><option key={n} value={n}>{n}</option>)}
            </select>
            <span className="text-gray-600">
              Showing <b>{Math.min(paged.length, filtered.length)}</b> of <b>{filtered.length}</b>
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Type</th>
                <th className="p-3">Ref</th>
                <th className="p-3">Party</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3">Date</th>
                <th className="p-3">Method</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.type}</td>
                  <td className="p-3">{r.ref}</td>
                  <td className="p-3">{r.party}</td>
                  <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                  <td className="p-3">{r.date}</td>
                  <td className="p-3">{r.method ?? "—"}</td>
                  <td className="p-3">{r.status}</td>
                </tr>
              ))}
              {paged.length===0 && (
                <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No transactions</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {page} / {pageCount}</span>
          <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>
    </div>
  );
}
