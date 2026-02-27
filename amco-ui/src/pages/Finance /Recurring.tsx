import { useState } from "react";
import { Badge, Modal, fmt, nextDate } from "./_ui";
import { FinanceToolbar } from "./_ui";

type Kind = "Office Rent"|"Workshop Rent"|"Vehicle Rent"|"Vehicle Maintenance"|"Vehicle Insurance"|"Bolo"|"Competency Certificate"|"GPS";
type Status = "Due"|"Notified"|"Paid"|"MgrApproved"|"ProofFiled";
type RB = { id:string; kind:Kind; cycle:"Monthly"|"Annual"|"Quarterly"; nextDue:string; amount:number; status:Status[]; proof?:string; };
const has=(r:RB,s:Status)=>r.status.includes(s);
const add=(r:RB,...ss:Status[])=>({...r, status:Array.from(new Set([...r.status,...ss]))});

export default function Recurring(){
  const [rows,setRows]=useState<RB[]>([
    { id:"RB-0001", kind:"Office Rent", cycle:"Monthly", nextDue:nextDate(7), amount:120_000, status:["Due","Notified"] },
    { id:"RB-0002", kind:"GPS", cycle:"Monthly", nextDue:nextDate(3), amount:6_000, status:["Due"] },
  ]);
  const [open,setOpen]=useState<RB|null>(null);
  const [q, setQ] = useState("");
  
  return (
    <div className="space-y-6">
      <FinanceToolbar
    title="Recurring"
    search={q}
    setSearch={(v) => { setQ(v);  }}
    
  />
      <h2 className="text-xl font-semibold">Recurring Bills</h2>
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100"><tr>
            <th className="p-3">Ref</th><th className="p-3">Type</th><th className="p-3">Cycle</th>
            <th className="p-3">Next Due</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
          </tr></thead>
          <tbody>
            {rows.map(r=>(
              <tr key={r.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{r.id}</td>
                <td className="p-3">{r.kind}</td>
                <td className="p-3">{r.cycle}</td>
                <td className="p-3">{r.nextDue}</td>
                <td className="p-3">ETB {fmt(r.amount)}</td>
                <td className="p-3 space-x-1">
                  <Badge ok={has(r,"Due")} label="Due" />
                  <Badge ok={has(r,"Notified")} label="Notified" />
                  <Badge ok={has(r,"MgrApproved")} label="Mgr Approved" />
                  <Badge ok={has(r,"Paid")} label="Paid" />
                  <Badge ok={has(r,"ProofFiled")} label="Proof Filed" />
                </td>
                <td className="p-3 text-right">
                  <button onClick={()=>setOpen(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title={`Recurring • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Type" v={open.kind} /><Info k="Cycle" v={open.cycle} />
              <Info k="Next Due" v={open.nextDue} /><Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"MgrApproved"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Manager Approve</button>
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"Paid"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Pay</button>
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"ProofFiled"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Record Proof</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Info({k,v}:{k:string; v:string}){return(<div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>);}
