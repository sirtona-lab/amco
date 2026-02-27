import { useMemo, useState, useEffect } from "react";
import { FinanceToolbar, Modal, Badge, fmt } from "./_ui";

type Location = "Office"|"Workshop"|"Procurement";
type RepStatus = "Notified"|"MgrApproved"|"Replenished";

type Replenishment = {
  id:string;
  location:Location;
  requestedBy:string;
  amount:number;
  requestedAt:string;
  status:RepStatus[];
  payRef?:string;
};

const has=(r:Replenishment,s:RepStatus)=>r.status.includes(s);
const add=(r:Replenishment,...ss:RepStatus[])=>({...r, status:Array.from(new Set([...r.status,...ss]))});

export default function PettyCashReplenishments(){
  const [q,setQ]=useState("");
  const [rows,setRows]=useState<Replenishment[]>([
    { id:"PR-0001", location:"Office", requestedBy:"finance@amco.com", amount:50000, requestedAt:"2025-09-17", status:["Notified"] },
    { id:"PR-0002", location:"Workshop", requestedBy:"plant@amco.com", amount:30000, requestedAt:"2025-09-18", status:["Notified"] },
  ]);
  const filtered=useMemo(()=>rows.filter(r=>`${r.id} ${r.location} ${r.requestedBy}`.toLowerCase().includes(q.toLowerCase())),[rows,q]);

  const [page,setPage]=useState(1); const [pageSize,setPageSize]=useState(10);
  useEffect(()=>setPage(1),[q]);
  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  const paged=useMemo(()=>filtered.slice((page-1)*pageSize,page*pageSize),[filtered,page,pageSize]);

  const [open,setOpen]=useState<Replenishment|null>(null);
  const [ref,setRef]=useState("");

  return (
    <div className="space-y-6">
      <FinanceToolbar title="Petty Cash Replenishments" search={q} setSearch={setQ} />

      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">Ref</th><th className="p-3">Location</th><th className="p-3">Requested By</th>
                <th className="p-3">Requested At</th><th className="p-3 text-right">Amount</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.location}</td>
                  <td className="p-3">{r.requestedBy}</td>
                  <td className="p-3">{r.requestedAt}</td>
                  <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                  <td className="p-3 space-x-1">
                    <Badge ok={has(r,"Notified")} label="Notified" />
                    <Badge ok={has(r,"MgrApproved")} label="Mgr Approved" />
                    <Badge ok={has(r,"Replenished")} label="Replenished" />
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={()=>setOpen(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                  </td>
                </tr>
              ))}
              {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No records</td></tr>}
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
        <Modal title={`Replenishment • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Location" v={open.location} /><Info k="Requested By" v={open.requestedBy} />
              <Info k="Requested At" v={open.requestedAt} /><Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"MgrApproved"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Manager Approve</button>
              <div className="flex items-center gap-2">
                <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add({...x, payRef:ref},"Replenished"):x))}
                        className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Mark Replenished</button>
                <input placeholder="Payment Ref" className="rounded border px-2 py-1 text-sm" value={ref} onChange={e=>setRef(e.target.value)} />
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Info({k,v}:{k:string; v:string}){return(<div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>);}
