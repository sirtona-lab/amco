import { useState } from "react";
import { Badge, Modal, fmt } from "./_ui";
import { FinanceToolbar } from "./_ui";

type Loan = { id:string; institution:string; agreementNo:string; agreedAmount:number; deposited:number; createdAt:string; status:("Recorded")[]; };
type Repay = { id:string; loanId:string; dueDate:string; amount:number; status:("Verified"|"MgrApproved"|"Paid")[]; payRef?:string; };

const has=(a:any,s:string)=>a.status.includes(s);
const add=(a:any,...s:string[])=>({...a, status: Array.from(new Set([...a.status, ...s]))});

export default function Loans(){
  const [loans]=useState<Loan[]>([
    { id:"LN-0001", institution:"Abyssinia Bank", agreementNo:"LA-2025-33", agreedAmount:2_000_000, deposited:2_000_000, createdAt:"2025-09-10", status:["Recorded"] },
  ]);
  const [repays,setRepays]=useState<Repay[]>([
    { id:"LR-0001", loanId:"LN-0001", dueDate:"2025-10-10", amount:100_000, status:[] },
  ]);

  const [open,setOpen]=useState<Loan|null>(null);
  const [openR,setOpenR]=useState<Repay|null>(null);
  const [q, setQ] = useState("");
  
  return (
    <div className="space-y-6">
      <FinanceToolbar
    title="Loans & Repayments"
    search={q}
    setSearch={(v) => { setQ(v);  }}
    
  />
      <h2 className="text-xl font-semibold">Loan Agreements</h2>
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100"><tr>
            <th className="p-3">Loan</th><th className="p-3">Institution</th><th className="p-3">Agreement</th>
            <th className="p-3">Agreed</th><th className="p-3">Deposited</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
          </tr></thead>
          <tbody>
            {loans.map(l=>(
              <tr key={l.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{l.id}</td>
                <td className="p-3">{l.institution}</td>
                <td className="p-3">{l.agreementNo}</td>
                <td className="p-3">ETB {fmt(l.agreedAmount)}</td>
                <td className="p-3">ETB {fmt(l.deposited)}</td>
                <td className="p-3"><Badge ok={has(l,"Recorded")} label="Recorded" /></td>
                <td className="p-3 text-right">
                  <button onClick={()=>setOpen(l)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="text-lg font-semibold">Loan Repayments</h3>
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100"><tr>
            <th className="p-3">Ref</th><th className="p-3">Loan</th><th className="p-3">Due</th><th className="p-3">Amount</th>
            <th className="p-3">Status</th><th className="p-3 text-right">Actions</th>
          </tr></thead>
          <tbody>
            {repays.map(r=>(
              <tr key={r.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{r.id}</td>
                <td className="p-3">{r.loanId}</td>
                <td className="p-3">{r.dueDate}</td>
                <td className="p-3">ETB {fmt(r.amount)}</td>
                <td className="p-3 space-x-1">
                  <Badge ok={has(r,"Verified")} label="Verified" />
                  <Badge ok={has(r,"MgrApproved")} label="Mgr Approved" />
                  <Badge ok={has(r,"Paid")} label="Paid" />
                </td>
                <td className="p-3 text-right">
                  <button onClick={()=>setOpenR(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title={`Loan • ${open.id}`} onClose={()=>setOpen(null)}>
          <div className="p-5 pt-0 grid sm:grid-cols-2 gap-3 text-sm">
            <Info k="Institution" v={open.institution} /><Info k="Agreement No" v={open.agreementNo} />
            <Info k="Agreed Amount" v={`ETB ${fmt(open.agreedAmount)}`} /><Info k="Deposited" v={`ETB ${fmt(open.deposited)}`} />
            <Info k="Recorded At" v={open.createdAt} />
          </div>
        </Modal>
      )}

      {openR && (
        <Modal title={`Repayment • ${openR.id}`} onClose={()=>setOpenR(null)}>
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Loan" v={openR.loanId} /><Info k="Due" v={openR.dueDate} />
              <Info k="Amount" v={`ETB ${fmt(openR.amount)}`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>setRepays(rs=>rs.map(x=>x.id===openR.id?add(x,"Verified"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Verify Balance</button>
              <button onClick={()=>setRepays(rs=>rs.map(x=>x.id===openR.id?add(x,"MgrApproved"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Manager Approve</button>
              <button onClick={()=>setRepays(rs=>rs.map(x=>x.id===openR.id?add(x,"Paid"):x))}
                      className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Pay & Update</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Info({k,v}:{k:string; v:string}){return(<div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>);}
