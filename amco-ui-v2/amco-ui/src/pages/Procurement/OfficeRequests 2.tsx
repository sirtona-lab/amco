import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import ImagePicker from "../../components/ImagePicker";
import type { ImageValue } from "../../components/ImagePicker";
import { fmt, uid } from "./lib/Types";

type Approval = "Draft"|"POCreated"|"DCEOServiceApproved"|"FinanceDraft"|"FinanceApproved"|"Rejected"|"Purchased"|"DeliveredSite";
type Row = {
  id:string; reqNo:string; requester:string; itemDesc:string; qty:number; unit:string; budget:number;
  status:Approval; receipts:string[]; reasonReject?:string;
};

const seed = (): Row[] => [
  { id:uid(), reqNo:"OP-1001", requester:"Office Manager", itemDesc:"Task chairs", qty:20, unit:"pcs", budget:180000, status:"FinanceDraft", receipts:[] },
  { id:uid(), reqNo:"OP-1002", requester:"Office Manager", itemDesc:"Printer Ink", qty:10, unit:"pcs", budget:25000, status:"POCreated", receipts:[] },
];

const STAGES: Approval[] = ["Draft","POCreated","DCEOServiceApproved","FinanceDraft","FinanceApproved","Rejected","Purchased","DeliveredSite"];

export default function OfficeRequests(){
  const [rows, setRows] = useState<Row[]>(seed());
  const [q, setQ] = useState(""); const [status, setStatus] = useState<""|Approval>("");

  const filtered = useMemo(()=> rows.filter(r=>{
    const hay = `${r.reqNo} ${r.requester} ${r.itemDesc}`.toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (status && r.status!==status) return false;
    return true;
  }),[rows,q,status]);

  const update = (id:string, patch: Partial<Row>) => setRows(prev=>prev.map(r=>r.id===id?({...r, ...patch}):r));
  const setStage = (id:string, s:Approval) => update(id, { status:s });

  // receipts
  const [open, setOpen] = useState(false);
  const [rid, setRid] = useState<string|null>(null);
  const [img, setImg] = useState<ImageValue>({url:null});

  const saveReceipt = ()=>{ if (!rid || !img.url) return setOpen(false); update(rid,{receipts:[...(rows.find(r=>r.id===rid)?.receipts||[]), img.url! ]}); setOpen(false); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <select value={status} onChange={e=>setStatus(e.target.value as Approval)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Status: All</option>{STAGES.map(s=><option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border bg-white">
        <div className="max-h-[70vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr>
                <th className="p-3">Req No</th><th className="p-3">Requester</th><th className="p-3">Item</th>
                <th className="p-3 text-right">Qty</th><th className="p-3">Unit</th><th className="p-3 text-right">Budget</th>
                <th className="p-3">Status</th><th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.reqNo}</td>
                  <td className="p-3">{r.requester}</td>
                  <td className="p-3">{r.itemDesc}</td>
                  <td className="p-3 text-right">{r.qty}</td>
                  <td className="p-3">{r.unit}</td>
                  <td className="p-3 text-right">ETB {fmt(r.budget)}</td>
                  <td className="p-3">
                    <select value={r.status} onChange={e=>setStage(r.id, e.target.value as Approval)} className="rounded border px-2 py-1 bg-white">
                      {STAGES.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      <button onClick={()=>update(r.id,{ status:"DCEOServiceApproved" })} className="rounded bg-emerald-600 px-2 py-1 text-xs text-cyan-800">DCEO Service Approve</button>
                      <button onClick={()=>update(r.id,{ status:"FinanceDraft" })} className="rounded bg-amber-500 px-2 py-1 text-xs text-cyan-800">Send Finance</button>
                      <button onClick={()=>{ setRid(r.id); setOpen(true); }} className="rounded bg-sky-600 px-2 py-1 text-xs text-cyan-800">Upload Receipt</button>
                      <button onClick={()=>update(r.id,{ status:"Rejected", reasonReject:"Not in budget" })} className="rounded bg-gray-800 px-2 py-1 text-xs text-cyan-800">Reject</button>
                    </div>
                    {r.receipts.length>0 && <div className="text-xs text-gray-600 mt-1">Receipts: {r.receipts.length}</div>}
                    {r.reasonReject && <div className="text-xs text-rose-700 mt-1">Reason: {r.reasonReject}</div>}
                  </td>
                </tr>
              ))}
              {filtered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No office requests</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={()=>setOpen(false)} title="Upload Receipt" footer={
        <>
          <button onClick={()=>setOpen(false)} className="rounded bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          <button onClick={saveReceipt} className="rounded bg-[#357482] px-4 py-2 text-sm text-cyan-800">Save</button>
        </>
      }>
        <ImagePicker value={img} onChange={setImg}/>
        <div className="mt-2 text-xs text-gray-500">Note: store uploaded URL on backend later.</div>
      </Modal>
    </div>
  );
}
