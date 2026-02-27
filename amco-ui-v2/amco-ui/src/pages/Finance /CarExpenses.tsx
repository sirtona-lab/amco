import { useMemo, useState, useEffect } from "react";
import { FinanceToolbar, Modal, Badge, fmt } from "./_ui";

type Kind = "Fuel"|"Cleaning"|"Tyre"|"Sudden Maintenance"|"Other";
type CEStatus = "Requested"|"VendorChecked"|"MgrApproved"|"Paid"|"ProofFiled";
type Method = "Cash"|"Bank Transfer"|"Cheque";

type CarExpense = {
  id:string;
  kind:Kind;
  vehicle:string;             // e.g., plate or id
  requester:string;           // logistics manager
  vendor?:string;             // if contract applies
  amount:number;
  date:string;
  status:CEStatus[];
  method?:Method;
  payRef?:string;
  proof?:string;
};

const has=(r:CarExpense,s:CEStatus)=>r.status.includes(s);
const add=(r:CarExpense,...ss:CEStatus[])=>({...r, status:Array.from(new Set([...r.status,...ss]))});

export default function CarExpenses(){
  const [q,setQ]=useState("");
  const [rows,setRows]=useState<CarExpense[]>([
    { id:"CE-0001", kind:"Fuel", vehicle:"AB-12345", requester:"logistics@amco.com", vendor:"National Oil", amount:6000, date:"2025-09-17", status:["Requested"] },
    { id:"CE-0002", kind:"Sudden Maintenance", vehicle:"AC-67890", requester:"logistics@amco.com", amount:25000, date:"2025-09-18", status:["Requested"] },
  ]);

  const filtered=useMemo(()=>rows.filter(r=>`${r.id} ${r.kind} ${r.vehicle} ${r.requester} ${r.vendor ?? ""}`.toLowerCase().includes(q.toLowerCase())),[rows,q]);

  const [page,setPage]=useState(1); const [pageSize,setPageSize]=useState(10);
  useEffect(()=>setPage(1),[q]);
  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  const paged=useMemo(()=>filtered.slice((page-1)*pageSize,page*pageSize),[filtered,page,pageSize]);

  const [open,setOpen]=useState<CarExpense|null>(null);
  const [method,setMethod]=useState<Method>("Bank Transfer");
  const [ref,setRef]=useState(""); const [proof,setProof]=useState("");

  return (
    <div className="space-y-6">
      <FinanceToolbar title="Car Expenses" search={q} setSearch={setQ} />

      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">Ref</th><th className="p-3">Type</th><th className="p-3">Vehicle</th>
                <th className="p-3">Requester</th><th className="p-3">Vendor</th>
                <th className="p-3">Date</th><th className="p-3 text-right">Amount</th>
                <th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.kind}</td>
                  <td className="p-3">{r.vehicle}</td>
                  <td className="p-3">{r.requester}</td>
                  <td className="p-3">{r.vendor ?? "—"}</td>
                  <td className="p-3">{r.date}</td>
                  <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                  <td className="p-3 space-x-1">
                    <Badge ok={has(r,"Requested")} label="Requested" />
                    <Badge ok={has(r,"VendorChecked")} label="Vendor OK" />
                    <Badge ok={has(r,"MgrApproved")} label="Mgr Approved" />
                    <Badge ok={has(r,"Paid")} label="Paid" />
                    <Badge ok={has(r,"ProofFiled")} label="Proof" />
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={()=>setOpen(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                  </td>
                </tr>
              ))}
              {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={9}>No records</td></tr>}
            </tbody>
          </table>
        </div>

        {/* pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <span className="text-sm text-gray-600">Rows</span>
          <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white">
            {[10,20,50].map(n=><option key={n} value={n}>{n}</option>)}
          </select>
          <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {page} / {pageCount}</span>
          <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>

      {open && (
        <Modal title={`Car Expense • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Type" v={open.kind} /><Info k="Vehicle" v={open.vehicle} />
              <Info k="Requester" v={open.requester} /><Info k="Vendor" v={open.vendor ?? "—"} />
              <Info k="Amount" v={`ETB ${fmt(open.amount)}`} /><Info k="Date" v={open.date} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"VendorChecked"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Check Vendor/Contract</button>
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"MgrApproved"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Manager Approve</button>
              <div className="flex items-center gap-2">
                <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add({...x, method, payRef:ref},"Paid"):x))}
                        className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Pay</button>
                <select value={method} onChange={e=>setMethod(e.target.value as any)} className="rounded border px-2 py-1 text-sm bg-white">
                  {["Cash","Bank Transfer","Cheque"].map(m=><option key={m}>{m}</option>)}
                </select>
                <input placeholder="Payment Ref" className="rounded border px-2 py-1 text-sm" value={ref} onChange={e=>setRef(e.target.value)} />
              </div>
              <div className="flex items-center gap-2">
                <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add({...x, proof},"ProofFiled"):x))}
                        className="px-3 py-2 rounded-lg text-sm bg-teal-600 text-cyan-800">Record Proof</button>
                <input placeholder="Proof ref / URL" className="rounded border px-2 py-1 text-sm" value={proof} onChange={e=>setProof(e.target.value)} />
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Info({k,v}:{k:string; v:string}){return(<div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>);}
