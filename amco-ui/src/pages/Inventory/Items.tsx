import { useMemo, useState, useEffect } from "react";
import Modal from "../../components/Modal";
// ✅ split value vs type
import ImagePicker from "../../components/ImagePicker";
import type { ImageValue } from "../../components/ImagePicker";


type Category = "Consumable"|"Spare Part"|"Material"|"Office"|"Other";
type Item = {
  id: string;
  sku: string;
  name: string;
  category: Category;
  unit: string;
  bin?: string;
  reorder: number;
  onHand: number;
  cost: number;
  image?: string | null; // preview URL
};

const seed = (): Item[] => [
  { id:"I-001", sku:"BRG-6204", name:"Bearing 6204", category:"Spare Part", unit:"pcs", bin:"A1", reorder:8, onHand:6, cost:250 },
  { id:"I-002", sku:"OIL-15W40", name:"Engine Oil 15W40", category:"Consumable", unit:"ltr", bin:"B1", reorder:25, onHand:30, cost:120 },
  { id:"I-003", sku:"PPR-A4", name:"A4 Paper", category:"Office", unit:"ream", bin:"O1", reorder:10, onHand:4, cost:350 },
];

function uid(){ return Math.random().toString(36).slice(2,9); }
function fmt(n:number){ return Number(n||0).toLocaleString("en-ET"); }

export default function Items(){
  const [rows, setRows] = useState<Item[]>(seed());
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<""|Category>("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [openForm, setOpenForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [form, setForm] = useState({
    sku:"", name:"", category:"Consumable" as Category, unit:"pcs", bin:"", reorder:0, onHand:0, cost:0,
    image: { url: null } as ImageValue
  });

  // filters
  const filtered = useMemo(()=> rows.filter(r=>{
    if (q.trim()){
      const hay = `${r.sku} ${r.name} ${r.bin||""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    if (cat && r.category!==cat) return false;
    return true;
  }),[rows,q,cat]);

  // paging
  useEffect(()=> setPage(1), [filtered.length, size]);
  const count = Math.max(1, Math.ceil(filtered.length/size));
  const paged = useMemo(()=> filtered.slice((page-1)*size, page*size), [filtered, page, size]);

  const lowCount = filtered.filter(r=>r.onHand<=r.reorder).length;

  const openAdd = () => {
    setEditId(null);
    setForm({ sku:"", name:"", category:"Consumable", unit:"pcs", bin:"", reorder:0, onHand:0, cost:0, image:{ url:null } });
    setOpenForm(true);
  };
  const openEdit = (r: Item) => {
    setEditId(r.id);
    setForm({ sku:r.sku, name:r.name, category:r.category, unit:r.unit, bin:r.bin||"", reorder:r.reorder, onHand:r.onHand, cost:r.cost, image:{ url:r.image||null } });
    setOpenForm(true);
  };

  const save = () => {
    if (!form.sku.trim() || !form.name.trim()) {
      alert("SKU and Name are required."); return;
    }
    if (editId){
      setRows(prev => prev.map(r=> r.id===editId ? ({
        ...r,
        sku:form.sku, name:form.name, category:form.category, unit:form.unit,
        bin:form.bin||undefined, reorder:Number(form.reorder), onHand:Number(form.onHand),
        cost:Number(form.cost), image: form.image.url || null
      }) : r));
    } else {
      setRows(prev => [
        { id: `I-${uid()}`, sku:form.sku, name:form.name, category:form.category, unit:form.unit,
          bin:form.bin||undefined, reorder:Number(form.reorder), onHand:Number(form.onHand),
          cost:Number(form.cost), image: form.image.url || null },
        ...prev
      ]);
    }
    setOpenForm(false);
  };

  const del = (id:string) => {
    if (!confirm("Delete this item?")) return;
    setRows(prev => prev.filter(r=>r.id!==id));
  };

  return (
    <div className="space-y-3">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e=>setQ(e.target.value)}
               placeholder="Search SKU / Name / Bin…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <select value={cat} onChange={e=>setCat(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Category: All</option>
          {["Consumable","Spare Part","Material","Office","Other"].map(c=><option key={c}>{c}</option>)}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={openAdd} className="rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800 hover:opacity-90">Add Item</button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KPI title="Total Items" value={filtered.length}/>
        <KPI title="Low Stock" value={lowCount} tone="warn"/>
        <KPI title="Avg Unit Cost" value={`ETB ${fmt(Math.round(
          filtered.reduce((s,r)=>s+r.cost,0)/(filtered.length||1)
        ))}`}/>
      </div>

      {/* table */}
      <div className="bg-white rounded-xl border">
        <div className="max-h-[65vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr>
                <th className="p-3">Image</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Bin</th>
                <th className="p-3 text-right">On Hand</th>
                <th className="p-3 text-right">Reorder</th>
                <th className="p-3 text-right">Cost</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3">
                    <div className="h-12 w-12 overflow-hidden rounded-md border bg-gray-50">
                      {r.image ? <img src={r.image} className="h-full w-full object-cover"/> : <div className="grid h-full w-full place-items-center text-[10px] text-gray-400">No image</div>}
                    </div>
                  </td>
                  <td className="p-3 font-medium">{r.sku}</td>
                  <td className="p-3">{r.name}</td>
                  <td className="p-3">
                    <select value={r.category} onChange={e=>setRows(prev=>prev.map(x=>x.id===r.id?({...x, category: e.target.value as Category}):x))}
                            className="rounded border px-2 py-1 bg-white">
                      {["Consumable","Spare Part","Material","Office","Other"].map(c=><option key={c}>{c}</option>)}
                    </select>
                  </td>
                  <td className="p-3">{r.bin || "—"}</td>
                  <td className="p-3 text-right">{r.onHand}</td>
                  <td className="p-3 text-right">{r.reorder}</td>
                  <td className="p-3 text-right">ETB {fmt(r.cost)}</td>
                  <td className="p-3">{r.unit}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button onClick={()=>openEdit(r)} className="rounded bg-gray-200 px-2 py-1 text-xs hover:bg-gray-300">Edit</button>
                      <button onClick={()=>del(r.id)} className="rounded bg-rose-600 px-2 py-1 text-xs text-cyan-800 hover:bg-rose-700">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={10}>No items</td></tr>}
            </tbody>
          </table>
        </div>

        {/* pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <span className="text-sm text-gray-600">Rows</span>
          <select value={size} onChange={e=>{setSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white">
            {[10,20,50,100].map(n=> <option key={n} value={n}>{n}</option>)}
          </select>
          <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {page} / {count}</span>
          <button disabled={page===count} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={page===count} onClick={()=>setPage(count)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>

      {/* ADD/EDIT MODAL */}
      <Modal open={openForm} onClose={()=>setOpenForm(false)} title={editId? "Edit Item" : "Add Item"}
        footer={
          <>
            <button onClick={()=>setOpenForm(false)} className="rounded-lg bg-gray-200 px-4 py-2 text-sm hover:bg-gray-300">Cancel</button>
            <button onClick={save} className="rounded-lg bg-[#357482] px-4 py-2 text-sm text-cyan-800 hover:opacity-90">
              {editId? "Save Changes" : "Create Item"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-3">
            <Field label="SKU" required>
              <input value={form.sku} onChange={e=>setForm({...form, sku:e.target.value})} className="w-full rounded-lg border px-3 py-2"/>
            </Field>
            <Field label="Name" required>
              <input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} className="w-full rounded-lg border px-3 py-2"/>
            </Field>
            <Field label="Category">
              <select value={form.category} onChange={e=>setForm({...form, category: e.target.value as Category})}
                className="w-full rounded-lg border px-3 py-2 bg-white">
                {["Consumable","Spare Part","Material","Office","Other"].map(c=><option key={c}>{c}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Unit">
                <input value={form.unit} onChange={e=>setForm({...form, unit:e.target.value})} className="w-full rounded-lg border px-3 py-2"/>
              </Field>
              <Field label="Bin">
                <input value={form.bin} onChange={e=>setForm({...form, bin:e.target.value})} className="w-full rounded-lg border px-3 py-2"/>
              </Field>
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Reorder">
                <input type="number" min={0} value={form.reorder} onChange={e=>setForm({...form, reorder:Number(e.target.value)})}
                  className="w-full rounded-lg border px-3 py-2"/>
              </Field>
              <Field label="On Hand">
                <input type="number" min={0} value={form.onHand} onChange={e=>setForm({...form, onHand:Number(e.target.value)})}
                  className="w-full rounded-lg border px-3 py-2"/>
              </Field>
              <Field label="Cost (ETB)">
                <input type="number" min={0} value={form.cost} onChange={e=>setForm({...form, cost:Number(e.target.value)})}
                  className="w-full rounded-lg border px-3 py-2"/>
              </Field>
            </div>
            <ImagePicker value={form.image} onChange={(v)=>setForm({...form, image:v})} label="Item Image"/>
            <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
              <b>Tip:</b> Image is stored client-side for now. When you add your API, upload to S3/MinIO and store the URL.
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function KPI({title, value, tone}:{title:string; value:string|number; tone?:"warn"}) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <div className="text-sm text-gray-500">{title}</div>
      <div className="text-3xl font-semibold mt-1">{value}</div>
      {tone==="warn" && <div className="mt-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">Attention</div>}
    </div>
  );
}
function Field({label, required, children}:{label:string; required?:boolean; children:any}){
  return (
    <label className="block">
      <div className="mb-1 text-sm font-medium text-gray-700">{label}{required && <span className="text-rose-600"> *</span>}</div>
      {children}
    </label>
  );
}
