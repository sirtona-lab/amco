import {  useState } from "react";
import { Badge, Modal, fmt, today } from "./_ui";
import { FinanceToolbar } from "./_ui";

type APStatus = "Scheduled" | "Prepared" | "Approved" | "Paid";
type Line = { id:string; vendor:string; po:string; dueDate:string; amount:number; status:APStatus[]; method?: "Cash"|"Bank Transfer"|"Cheque" };
const has = (l:Line,s:APStatus)=>l.status.includes(s);
const add = (l:Line,...ss:APStatus[])=>({...l, status: Array.from(new Set([...l.status, ...ss]))});

export default function CreditVendors(){
  const [rows,setRows]=useState<Line[]>([
    { id:"AP-0001", vendor:"Furniture Market", po:"PO-OFF-0101", dueDate:today(), amount:45000, status:["Scheduled"] },
    { id:"AP-0002", vendor:"Colors Ltd", po:"PO-PRJ-0002", dueDate:"2025-10-05", amount:30000, status:["Scheduled"] },
  ]);
  const [q,setQ]=useState(""); const filtered=rows.filter(r=>`${r.id} ${r.vendor} ${r.po}`.toLowerCase().includes(q.toLowerCase()));
  const [open,setOpen]=useState<Line|null>(null);
  const prepare = (id:string)=>setRows(rs=>rs.map(r=>r.id===id?add(r,"Prepared"):r));
  const approve = (id:string)=>setRows(rs=>rs.map(r=>r.id===id?add(r,"Approved"):r));
  const pay = (id:string, method:Line["method"])=>setRows(rs=>rs.map(r=>r.id===id?add({...r, method}, "Paid"):r));
  return (
    <div className="space-y-4">
      <FinanceToolbar
    title="Credit Vendors"
    search={q}
    setSearch={(v) => { setQ(v);  }}
    
  />
      <div className="flex gap-2 items-center">
        <h2 className="text-xl font-semibold">Credit Vendors (Accounts Payable)</h2>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search vendor / PO" className="ml-auto rounded border px-3 py-2 text-sm" />
      </div>
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100"><tr>
            <th className="p-3">AP</th><th className="p-3">Vendor</th><th className="p-3">PO</th>
            <th className="p-3">Due</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
          </tr></thead>
          <tbody>
            {filtered.map(l=>(
              <tr key={l.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{l.id}</td>
                <td className="p-3">{l.vendor}</td>
                <td className="p-3">{l.po}</td>
                <td className="p-3">{l.dueDate}</td>
                <td className="p-3">ETB {fmt(l.amount)}</td>
                <td className="p-3 space-x-1">
                  <Badge ok={has(l,"Scheduled")} label="Scheduled" />
                  <Badge ok={has(l,"Prepared")} label="Prepared" />
                  <Badge ok={has(l,"Approved")} label="Approved" />
                  <Badge ok={has(l,"Paid")} label="Paid" />
                </td>
                <td className="p-3 text-right">
                  <button onClick={()=>setOpen(l)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title={`AP • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Info k="Vendor" v={open.vendor} /><Info k="PO" v={open.po} />
              <Info k="Due" v={open.dueDate} /><Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>prepare(open.id)} className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Prepare Approval</button>
              <button onClick={()=>approve(open.id)} className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Approve</button>
              <Pay onPay={(m)=>pay(open.id,m)} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Info({k,v}:{k:string; v:string}){return(<div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>);}
function Pay({onPay}:{onPay:(m:"Cash"|"Bank Transfer"|"Cheque")=>void}){const [m,setM]=useState<"Cash"|"Bank Transfer"|"Cheque">("Bank Transfer");
  return(<div className="flex items-center gap-2">
    <button onClick={()=>onPay(m)} className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Pay</button>
    <select value={m} onChange={e=>setM(e.target.value as any)} className="rounded border px-2 py-1 text-sm bg-white">
      {["Cash","Bank Transfer","Cheque"].map(p=><option key={p}>{p}</option>)}
    </select>
  </div>);
}
