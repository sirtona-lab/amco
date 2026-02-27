import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import ImagePicker from "../../components/ImagePicker";
import type { ImageValue } from "../../components/ImagePicker";
import {  uid } from "./lib/Types";

type Category = "Consumable"|"Spare Part"|"Material"|"Office"|"Other";
type Item = { id:string; sku:string; name:string; category:Category; unit:string; reorder:number; image?:string|null; };
type Vendor = { id:string; name:string; tin:string; phone?:string; email?:string; address?:string; preferred?:boolean };

const seedItems = (): Item[] => [
  { id:"I1", sku:"BRG-6204", name:"Bearing 6204", category:"Spare Part", unit:"pcs", reorder:8 },
  { id:"I2", sku:"OIL-15W40", name:"Engine Oil 15W40", category:"Consumable", unit:"ltr", reorder:25 },
];
const seedVendors = (): Vendor[] => [
  { id:"V1", name:"Vendor A", tin:"0001234567", phone:"+2519...", email:"a@vendor.com", address:"Addis", preferred:true },
  { id:"V2", name:"Vendor B", tin:"0007654321", phone:"+2519...", email:"b@vendor.com", address:"Addis" },
];

export default function UploadData(){
  const [tab, setTab] = useState<"Items"|"Vendors">("Items");
  const [items, setItems] = useState<Item[]>(seedItems());
  const [vendors, setVendors] = useState<Vendor[]>(seedVendors());
  const [q, setQ] = useState("");

  // item form
  const [openItem, setOpenItem] = useState(false);
  const [editItemId, setEditItemId] = useState<string|null>(null);
  const [itemForm, setItemForm] = useState<{ sku:string; name:string; category:Category; unit:string; reorder:number; image:ImageValue }>({
    sku:"", name:"", category:"Consumable", unit:"pcs", reorder:0, image:{ url:null }
  });

  // vendor form
  const [openVendor, setOpenVendor] = useState(false);
  const [editVendorId, setEditVendorId] = useState<string|null>(null);
  const [vendorForm, setVendorForm] = useState<Vendor>({ id:"", name:"", tin:"" });

  const itemsFiltered = useMemo(()=> items.filter(i=>{
    const t = q.toLowerCase(); return !q || `${i.sku} ${i.name}`.toLowerCase().includes(t);
  }),[items,q]);
  const vendorsFiltered = useMemo(()=> vendors.filter(v=>{
    const t = q.toLowerCase(); return !q || `${v.name} ${v.tin}`.toLowerCase().includes(t);
  }),[vendors,q]);

  const startAddItem = ()=>{ setEditItemId(null); setItemForm({ sku:"",name:"",category:"Consumable",unit:"pcs",reorder:0, image:{url:null} }); setOpenItem(true); };
  const startEditItem = (x:Item)=>{ setEditItemId(x.id); setItemForm({ sku:x.sku, name:x.name, category:x.category, unit:x.unit, reorder:x.reorder, image:{url:x.image||null} }); setOpenItem(true); };
  const saveItem = ()=>{
    if (!itemForm.sku || !itemForm.name) return alert("SKU and Name required.");
    if (editItemId){
      setItems(prev=>prev.map(x=> x.id===editItemId ? ({...x, ...itemForm, image:itemForm.image.url||null}) : x));
    } else {
      setItems(prev=>[{ id:uid(), ...itemForm, image:itemForm.image.url||null }, ...prev]);
    }
    setOpenItem(false);
  };
  const delItem = (id:string)=>{ if (!confirm("Delete item?")) return; setItems(prev=>prev.filter(x=>x.id!==id)); };

  const startAddVendor = ()=>{ setEditVendorId(null); setVendorForm({ id:"", name:"", tin:"" }); setOpenVendor(true); };
  const startEditVendor = (v:Vendor)=>{ setEditVendorId(v.id); setVendorForm({...v}); setOpenVendor(true); };
  const saveVendor = ()=>{
    if (!vendorForm.name || !vendorForm.tin) return alert("Name and TIN required.");
    if (editVendorId) setVendors(prev=>prev.map(v=> v.id===editVendorId ? vendorForm : v));
    else setVendors(prev=>[{ ...vendorForm, id:uid() }, ...prev]);
    setOpenVendor(false);
  };
  const delVendor = (id:string)=>{ if (!confirm("Delete vendor?")) return; setVendors(prev=>prev.filter(x=>x.id!==id)); };

  return (
    <div className="space-y-4">
      {/* tabs */}
      <div className="flex items-center gap-2">
        {(["Items","Vendors"] as const).map(t=>(
          <button key={t} onClick={()=>setTab(t)} className={`px-4 py-2 rounded-lg text-sm ${tab===t?"bg-[#357482] text-cyan-800":"bg-gray-200"}`}>{t}</button>
        ))}
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search…" className="ml-auto w-72 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
      </div>

      {/* content */}
      {tab==="Items" ? (
        <div className="rounded-2xl border bg-white">
          <div className="p-3 border-b flex items-center">
            <div className="font-medium">Items Master</div>
            <button onClick={startAddItem} className="ml-auto rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800">Add Item</button>
          </div>
          <div className="max-h-[65vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100 sticky top-0">
                <tr>
                  <th className="p-3">Image</th><th className="p-3">SKU</th><th className="p-3">Name</th>
                  <th className="p-3">Category</th><th className="p-3">Unit</th><th className="p-3 text-right">Reorder</th><th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {itemsFiltered.map(x=>(
                  <tr key={x.id} className="border-t hover:bg-gray-50">
                    <td className="p-3">
                      <div className="h-10 w-10 border rounded overflow-hidden bg-gray-50">
                        {x.image ? <img src={x.image} className="h-full w-full object-cover"/> : <div className="text-[10px] grid place-items-center h-full text-gray-400">No image</div>}
                      </div>
                    </td>
                    <td className="p-3 font-medium">{x.sku}</td>
                    <td className="p-3">{x.name}</td>
                    <td className="p-3">{x.category}</td>
                    <td className="p-3">{x.unit}</td>
                    <td className="p-3 text-right">{x.reorder}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button onClick={()=>startEditItem(x)} className="rounded bg-gray-200 px-2 py-1 text-xs">Edit</button>
                        <button onClick={()=>delItem(x.id)} className="rounded bg-rose-600 px-2 py-1 text-xs text-cyan-800">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {itemsFiltered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No items</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border bg-white">
          <div className="p-3 border-b flex items-center">
            <div className="font-medium">Vendors</div>
            <button onClick={startAddVendor} className="ml-auto rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800">Add Vendor</button>
          </div>
          <div className="max-h-[65vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100 sticky top-0">
                <tr>
                  <th className="p-3">Name</th><th className="p-3">TIN</th><th className="p-3">Phone</th><th className="p-3">Email</th><th className="p-3">Address</th><th className="p-3">Preferred</th><th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vendorsFiltered.map(v=>(
                  <tr key={v.id} className="border-t hover:bg-gray-50">
                    <td className="p-3 font-medium">{v.name}</td>
                    <td className="p-3">{v.tin}</td>
                    <td className="p-3">{v.phone||"—"}</td>
                    <td className="p-3">{v.email||"—"}</td>
                    <td className="p-3">{v.address||"—"}</td>
                    <td className="p-3">{v.preferred? "Yes":"No"}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button onClick={()=>startEditVendor(v)} className="rounded bg-gray-200 px-2 py-1 text-xs">Edit</button>
                        <button onClick={()=>delVendor(v.id)} className="rounded bg-rose-600 px-2 py-1 text-xs text-cyan-800">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {vendorsFiltered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No vendors</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Item modal */}
      <Modal open={openItem} onClose={()=>setOpenItem(false)} title={editItemId? "Edit Item":"Add Item"} footer={
        <>
          <button onClick={()=>setOpenItem(false)} className="rounded-lg bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          <button onClick={saveItem} className="rounded-lg bg-[#357482] px-4 py-2 text-sm text-cyan-800">{editItemId? "Save":"Create"}</button>
        </>
      }>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="SKU" required><input value={itemForm.sku} onChange={e=>setItemForm({...itemForm, sku:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Name" required><input value={itemForm.name} onChange={e=>setItemForm({...itemForm, name:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Category">
            <select value={itemForm.category} onChange={e=>setItemForm({...itemForm, category:e.target.value as Category})} className="w-full rounded-lg border px-3 py-2 bg-white">
              {["Consumable","Spare Part","Material","Office","Other"].map(c=><option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Unit"><input value={itemForm.unit} onChange={e=>setItemForm({...itemForm, unit:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Reorder"><input type="number" min={0} value={itemForm.reorder} onChange={e=>setItemForm({...itemForm, reorder:Number(e.target.value)})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <div className="md:col-span-2"><ImagePicker value={itemForm.image} onChange={(v)=>setItemForm({...itemForm, image:v})} label="Image"/></div>
        </div>
      </Modal>

      {/* Vendor modal */}
      <Modal open={openVendor} onClose={()=>setOpenVendor(false)} title={editVendorId? "Edit Vendor":"Add Vendor"} footer={
        <>
          <button onClick={()=>setOpenVendor(false)} className="rounded-lg bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          <button onClick={saveVendor} className="rounded-lg bg-[#357482] px-4 py-2 text-sm text-cyan-800">{editVendorId? "Save":"Create"}</button>
        </>
      }>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Name" required><input value={vendorForm.name} onChange={e=>setVendorForm({...vendorForm, name:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="TIN" required><input value={vendorForm.tin} onChange={e=>setVendorForm({...vendorForm, tin:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Phone"><input value={vendorForm.phone||""} onChange={e=>setVendorForm({...vendorForm, phone:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Email"><input value={vendorForm.email||""} onChange={e=>setVendorForm({...vendorForm, email:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <Field label="Address"><input value={vendorForm.address||""} onChange={e=>setVendorForm({...vendorForm, address:e.target.value})} className="w-full rounded-lg border px-3 py-2"/></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!vendorForm.preferred} onChange={e=>setVendorForm({...vendorForm, preferred:e.target.checked})}/> Preferred vendor</label>
        </div>
      </Modal>
    </div>
  );
}

function Field({label, required, children}:{label:string; required?:boolean; children:any}){
  return <label className="block"><div className="mb-1 text-sm font-medium text-gray-700">{label}{required && <span className="text-rose-600"> *</span>}</div>{children}</label>;
}
