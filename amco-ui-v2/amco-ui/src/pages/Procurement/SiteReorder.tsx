import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import ImagePicker from "../../components/ImagePicker";
import type { ImageValue } from "../../components/ImagePicker";
import { fmt, uid } from "./lib/Types";
import PurchaseRequestForm from "../../components/PurchaseRequestForm";
import type { SiteReorderRow } from "../../components/PurchaseRequestForm";


type Channel = "Site"|"Reorder";
type Approval = "Draft"|"PlantApproved"|"ToStore"|"POCreated"|"DCEOApproved"|"FinanceDraft"|"Escalated"|"FinanceApproved"|"Rejected"|"Purchased"|"DeliveredStore"|"DeliveredSite";
type Row = {
  id:string; channel:Channel; reqNo:string; requester:string; dept:"Operation"|"Office";
  vendor?:string; budget:number; status:Approval;
  items: { sku:string; name:string; qty:number; unit:string; estPrice:number; actPrice?:number }[];
  receipts: string[]; // image URLs
  grn?:string; siv?:string;
  reasonReject?: string;
};

const seed = (): Row[] => [
  {
    id: uid(), channel:"Site", reqNo:"PR-001", requester:"Site Supervisor", dept:"Operation", budget:120000, status:"FinanceDraft",
    vendor:"Vendor A",
    items:[{sku:"CEM-42", name:"Cement 42.5", qty:100, unit:"bag", estPrice:600}],
    receipts:[]
  },
  {
    id: uid(), channel:"Reorder", reqNo:"PR-002", requester:"Store Keeper", dept:"Operation", budget:25000, status:"PlantApproved",
    items:[{sku:"BRG-6204", name:"Bearing 6204", qty:10, unit:"pcs", estPrice:250}],
    receipts:[]
  }
];

const STAGES: Approval[] = ["Draft","PlantApproved","ToStore","POCreated","DCEOApproved","FinanceDraft","Escalated","FinanceApproved","Rejected","Purchased","DeliveredStore","DeliveredSite"];

export default function SiteReorder(){
  const [rows, setRows] = useState<Row[]>(seed());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<""|Approval>("");
  const [onlyPending, setOnlyPending] = useState(false);

  // item modal
  const [openItems, setOpenItems] = useState(false);
  const [curId, setCurId] = useState<string|null>(null);

  // receipts modal
  const [openReceipt, setOpenReceipt] = useState(false);
  const [receiptForm, setReceiptForm] = useState<{ img: ImageValue }>({ img:{url:null} });

  const [openNew, setOpenNew] = useState(false);


  const filtered = useMemo(()=> rows.filter(r=>{
    const hay = `${r.reqNo} ${r.requester} ${r.items.map(i=>i.sku+i.name).join(" ")}`.toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (status && r.status!==status) return false;
    if (onlyPending && !["FinanceDraft","Escalated"].includes(r.status)) return false;
    return true;
  }),[rows,q,status,onlyPending]);

  const update = (id:string, patch: Partial<Row>) => setRows(prev=>prev.map(r=>r.id===id?({...r, ...patch}):r));
  const setStage = (id:string, s:Approval) => update(id, { status:s });

  

  const saveReceipt = () => {
    if (!curId || !receiptForm.img.url) return setOpenReceipt(false);
    setRows(prev=>prev.map(r=> r.id===curId ? ({...r, receipts:[...r.receipts, receiptForm.img.url as string]}) : r));
    setOpenReceipt(false);
  };

  // quick GRN/SIV generators (demo)
  const genGRN = (id:string, dest:"Store"|"Site") => {
    const grn = `GRN-${Math.floor(Math.random()*9000+1000)}`;
    const siv = dest==="Site" ? `SIV-${Math.floor(Math.random()*9000+1000)}` : undefined;
    setRows(prev=>prev.map(r=> r.id===id ? ({...r, grn, siv, status: dest==="Site" ? "DeliveredSite" : "DeliveredStore"}) : r));
  };
  const createRow = (row: SiteReorderRow) => {
    setRows(prev => [row, ...prev]);
  };
  return (
    <div className="space-y-3">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
            <button
        onClick={() => setOpenNew(true)}
        className="ml-auto rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800"
        >
        New Request
        </button>
        <div className="text-sm text-gray-600">{/* move this after the button */}Rows: {filtered.length}</div>

        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search PR/Requester/SKU…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <select value={status} onChange={e=>setStatus(e.target.value as Approval)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Status: All</option>{STAGES.map(s=><option key={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyPending} onChange={e=>setOnlyPending(e.target.checked)} /> Only pending (Finance/Escalated)
        </label>
        <div className="ml-auto text-sm text-gray-600">Rows: {filtered.length}</div>
      </div>

      <div className="rounded-2xl border bg-white">
        <div className="max-h-[70vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr>
                <th className="p-3">PR No</th><th className="p-3">Channel</th><th className="p-3">Requester</th><th className="p-3">Dept</th>
                <th className="p-3">Vendor</th><th className="p-3 text-right">Budget</th><th className="p-3">Status</th><th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.reqNo}</td>
                  <td className="p-3">{r.channel}</td>
                  <td className="p-3">{r.requester}</td>
                  <td className="p-3">{r.dept}</td>
                  <td className="p-3">{r.vendor || "—"}</td>
                  <td className="p-3 text-right">ETB {fmt(r.budget)}</td>
                  <td className="p-3">
                    <select value={r.status} onChange={e=>setStage(r.id, e.target.value as Approval)} className="rounded border px-2 py-1 bg-white">
                      {STAGES.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      <button onClick={()=>{ setCurId(r.id); setOpenItems(true); }} className="rounded bg-gray-200 px-2 py-1 text-xs">Items</button>
                      <button onClick={()=>update(r.id, { status:"FinanceDraft" })} className="rounded bg-amber-500 px-2 py-1 text-xs text-cyan-800">Send to Finance</button>
                      <button onClick={()=>update(r.id, { status:"Escalated" })} className="rounded bg-rose-600 px-2 py-1 text-xs text-cyan-800">Escalate</button>
                      <button onClick={()=>update(r.id, { status:"FinanceApproved" })} className="rounded bg-emerald-600 px-2 py-1 text-xs text-cyan-800">Finance Approve</button>
                      <button onClick={()=>update(r.id, { status:"Rejected", reasonReject:"Over budget" })} className="rounded bg-gray-800 px-2 py-1 text-xs text-cyan-800">Reject</button>
                      <button onClick={()=>{ setCurId(r.id); setOpenReceipt(true); }} className="rounded bg-sky-600 px-2 py-1 text-xs text-cyan-800">Upload Receipt</button>
                      <button onClick={()=>genGRN(r.id,"Store")} className="rounded bg-[#357482] px-2 py-1 text-xs text-cyan-800">GRN (Store)</button>
                      <button onClick={()=>genGRN(r.id,"Site")} className="rounded bg-[#357482] px-2 py-1 text-xs text-cyan-800">GRN+SIV (Site)</button>
                    </div>
                    {r.grn && <div className="text-xs text-gray-600 mt-1">GRN: <b>{r.grn}</b> {r.siv? <> / SIV: <b>{r.siv}</b></> : null}</div>}
                    {r.reasonReject && <div className="text-xs text-rose-700 mt-1">Reason: {r.reasonReject}</div>}
                    {!!r.receipts.length && <div className="text-xs text-gray-600 mt-1">Receipts: {r.receipts.length}</div>}
                  </td>
                </tr>
              ))}
              {filtered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No requests</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Items modal */}
      <Modal open={openItems} onClose={()=>setOpenItems(false)} title="Purchase Items">
        {curId && (
          <ItemsEditor
            row={rows.find(x=>x.id===curId)!}
            onChange={(newItems)=>update(curId,{items:newItems})}
          />
        )}
      </Modal>

      {/* Receipt upload */}
      <Modal open={openReceipt} onClose={()=>setOpenReceipt(false)} title="Upload Receipt" footer={
        <>
          <button onClick={()=>setOpenReceipt(false)} className="rounded bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          <button onClick={saveReceipt} className="rounded bg-[#357482] px-4 py-2 text-sm text-cyan-800">Save</button>
        </>
      }>
        <ImagePicker value={receiptForm.img} onChange={(v)=>setReceiptForm({img:v})}/>
        <div className="mt-2 text-xs text-gray-500">Note: stored client-side for now. Wire to storage later.</div>
      </Modal>
      <PurchaseRequestForm<SiteReorderRow>
  open={openNew}
  onClose={() => setOpenNew(false)}
  siteOrReorder
  onCreate={createRow}
/>

    </div>
  );
}

function ItemsEditor({row, onChange}:{row: any; onChange:(items:any[])=>void}){
  const items = row.items as { sku:string; name:string; qty:number; unit:string; estPrice:number; actPrice?:number }[];
  return (
    <div className="rounded-xl border overflow-hidden">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-100">
          <tr>
            <th className="p-3 text-left">SKU</th>
            <th className="p-3 text-left">Name</th>
            <th className="p-3 text-right">Qty</th>
            <th className="p-3">Unit</th>
            <th className="p-3 text-right">Est. Price</th>
            <th className="p-3 text-right">Actual Price</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it,idx)=>(
            <tr key={it.sku} className="border-t">
              <td className="p-3 font-medium">{it.sku}</td>
              <td className="p-3">{it.name}</td>
              <td className="p-3 text-right">
                <input type="number" min={0} value={it.qty}
                  onChange={e=>{ const val=Number(e.target.value); const copy=items.slice(); copy[idx]={...it, qty:val}; onChange(copy); }}
                  className="w-24 rounded border px-2 py-1 text-right"/>
              </td>
              <td className="p-3">{it.unit}</td>
              <td className="p-3 text-right">ETB {fmt(it.estPrice)}</td>
              <td className="p-3 text-right">
                <input type="number" min={0} value={it.actPrice??it.estPrice}
                  onChange={e=>{ const val=Number(e.target.value); const copy=items.slice(); copy[idx]={...it, actPrice:val}; onChange(copy); }}
                  className="w-28 rounded border px-2 py-1 text-right"/>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
