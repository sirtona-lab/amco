import { useState } from "react";
import { Badge, Modal, fmt } from "./_ui";
import { FinanceToolbar } from "./_ui";

type Kind = "Electricity"|"Water"|"Communication"|"Waste";
type Status = "Received"|"CrossChecked"|"Paid";
type Util = { id:string; kind:Kind; site:"Office"|"Warehouse"; vendor?:string; period:string; amount:number; details?:string; status:Status[]; payMethod?:"Cash"|"Bank Transfer"|"Cheque" };

const has=(u:Util,s:Status)=>u.status.includes(s);
const add=(u:Util,...ss:Status[])=>({...u, status: Array.from(new Set([...u.status,...ss]))});

export default function Utilities(){
  const [rows,setRows]=useState<Util[]>([
    { id:"UT-0001", kind:"Electricity", site:"Office", period:"2025-08", amount:12000, details:"Letter billing", status:["Received"] },
    { id:"UT-0002", kind:"Water", site:"Warehouse", period:"2025-08", amount:6000, details:"Tanker vendor: Nile Water", status:["Received"] },
    { id:"UT-0003", kind:"Communication", site:"Office", period:"2025-09", amount:4500, details:"EthioTele pre-paid monthly", status:["Received"] },
  ]);
  const [open,setOpen]=useState<Util|null>(null);
 const [q, setQ] = useState("");
  return (
    <div className="space-y-6">
      <FinanceToolbar
    title="Utilities"
    search={q}
    setSearch={(v) => { setQ(v); }}
    
  />
      <h2 className="text-xl font-semibold">Utility Expenses</h2>
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100"><tr>
            <th className="p-3">Ref</th><th className="p-3">Type</th><th className="p-3">Site</th>
            <th className="p-3">Period</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
          </tr></thead>
          <tbody>
            {rows.map(u=>(
              <tr key={u.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{u.id}</td>
                <td className="p-3">{u.kind}</td>
                <td className="p-3">{u.site}</td>
                <td className="p-3">{u.period}</td>
                <td className="p-3">ETB {fmt(u.amount)}</td>
                <td className="p-3 space-x-1">
                  <Badge ok={has(u,"Received")} label="Received" />
                  <Badge ok={has(u,"CrossChecked")} label="Cross-Checked" />
                  <Badge ok={has(u,"Paid")} label="Paid" />
                </td>
                <td className="p-3 text-right"><button onClick={()=>setOpen(u)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title={`Utility • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Type" v={open.kind} /><Info k="Site" v={open.site} />
              <Info k="Period" v={open.period} /><Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
            </div>
            <div className="rounded border p-3 bg-gray-50">{open.details || "—"}</div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>setRows(rs=>rs.map(x=>x.id===open.id?add(x,"CrossChecked"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Cross-check</button>
              <Pay onPay={(m)=>setRows(rs=>rs.map(x=>x.id===open.id?add({...x, payMethod:m},"Paid"):x))}/>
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
