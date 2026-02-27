import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import { uid, fmt, today } from "./lib/Types";

type Quote = { vendor:string; price:number; note?:string };
type Row = { id:string; title:string; desc:string; created:string; quotes:Quote[]; chosen?:string; status:"Open"|"Closed" };

const seed = (): Row[] => [
  { id:uid(), title:"Engine Oil 15W40", desc:"200 liters", created:today(), quotes:[{vendor:"Vendor A", price:120*200},{vendor:"Vendor B", price:118*200}], status:"Open" }
];

export default function Proforma(){
  const [rows, setRows] = useState<Row[]>(seed());
  const [q, setQ] = useState("");

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Row>({ id:"", title:"", desc:"", created:today(), quotes:[], status:"Open" });

  const filtered = useMemo(()=> rows.filter(r=>{
    if (!q.trim()) return true; const t=q.toLowerCase();
    return (r.title+" "+r.desc).toLowerCase().includes(t);
  }),[rows,q]);

  const create = ()=>{ setDraft({ id:"", title:"", desc:"", created:today(), quotes:[], status:"Open" }); setOpen(true); };
  const save = ()=>{
    if (!draft.title) return alert("Title required.");
    setRows(prev=>[{ ...draft, id: uid() }, ...prev]); setOpen(false);
  };
  const addQuote = ()=> setDraft({...draft, quotes:[...draft.quotes, { vendor:"", price:0 }]});
  const choose = (id:string, vendor:string)=> setRows(prev=>prev.map(r=> r.id===id? ({...r, chosen:vendor, status:"Closed"}):r));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search proforma…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <button onClick={create} className="ml-auto rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800">New Proforma</button>
      </div>

      <div className="rounded-2xl border bg-white">
        <div className="max-h-[70vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr><th className="p-3">Title</th><th className="p-3">Description</th><th className="p-3">Created</th><th className="p-3">Quotes</th><th className="p-3">Chosen</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.title}</td>
                  <td className="p-3">{r.desc}</td>
                  <td className="p-3">{r.created}</td>
                  <td className="p-3">{r.quotes.map(q=>`${q.vendor || "?"}: ETB ${fmt(q.price)}`).join(" | ")}</td>
                  <td className="p-3">{r.chosen || "—"}</td>
                  <td className="p-3">{r.status}</td>
                  <td className="p-3">
                    {r.status==="Open" && r.quotes.map(q=>
                      <button key={q.vendor+q.price} onClick={()=>choose(r.id, q.vendor)} className="mr-2 rounded bg-emerald-600 px-2 py-1 text-xs text-cyan-800">
                        Choose {q.vendor || "Vendor"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No proforma</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={()=>setOpen(false)} title="New Proforma" footer={
        <>
          <button onClick={()=>setOpen(false)} className="rounded bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          <button onClick={save} className="rounded bg-[#357482] px-4 py-2 text-sm text-cyan-800">Create</button>
        </>
      }>
        <div className="space-y-3">
          <Field label="Title" required><input value={draft.title} onChange={e=>setDraft({...draft, title:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Description"><input value={draft.desc} onChange={e=>setDraft({...draft, desc:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <div className="rounded-xl border overflow-hidden">
            <div className="p-3 border-b flex items-center">
              <div className="font-medium">Quotes</div>
              <button onClick={addQuote} className="ml-auto rounded bg-gray-200 px-2 py-1 text-xs">Add Quote</button>
            </div>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100"><tr><th className="p-3">Vendor</th><th className="p-3 text-right">Price</th><th className="p-3">Note</th></tr></thead>
              <tbody>
                {draft.quotes.map((q,idx)=>(
                  <tr key={idx} className="border-t">
                    <td className="p-3"><input value={q.vendor} onChange={e=>{const c=draft.quotes.slice(); c[idx]={...q, vendor:e.target.value}; setDraft({...draft, quotes:c});}} className="w-full rounded border px-2 py-1"/></td>
                    <td className="p-3 text-right"><input type="number" min={0} value={q.price} onChange={e=>{const c=draft.quotes.slice(); c[idx]={...q, price:Number(e.target.value)}; setDraft({...draft, quotes:c});}} className="w-32 rounded border px-2 py-1 text-right"/></td>
                    <td className="p-3"><input value={q.note||""} onChange={e=>{const c=draft.quotes.slice(); c[idx]={...q, note:e.target.value}; setDraft({...draft, quotes:c});}} className="w-full rounded border px-2 py-1"/></td>
                  </tr>
                ))}
                {draft.quotes.length===0 && <tr><td className="p-3 text-gray-500" colSpan={3}>No quotes</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Field({label, required, children}:{label:string; required?:boolean; children:any}){
  return <label className="block"><div className="mb-1 text-sm font-medium text-gray-700">{label}{required && <span className="text-rose-600"> *</span>}</div>{children}</label>;
}
