import { useMemo, useState, useEffect } from "react";
import { jsPDF } from "jspdf";
import "jspdf-autotable";

type AssetStatus = "Active" | "Under Repair" | "Disposed";
type DepMethod = "Straight Line" | "Declining";

type Asset = {
  id: string;
  tag: string;
  name: string;
  category: "Vehicle"|"Machine"|"IT"|"Furniture"|"Building"|"Other";
  location: "Office"|"Workshop"|"Warehouse"|"Site";
  acquired: string;     // date
  cost: number;
  lifeMonths: number;
  method: DepMethod;
  status: AssetStatus;
};


const fmt = (n:number)=>Number(n||0).toLocaleString("en-ET");
const today = () => new Date().toISOString().slice(0,10);

const seedAssets = (): Asset[] => [
  { id:"A-001", tag:"AS-TRK-01", name:"Dump Truck", category:"Vehicle", location:"Site", acquired:"2024-01-01", cost: 4_500_000, lifeMonths: 84, method:"Straight Line", status:"Active" },
  { id:"A-002", tag:"AS-LPT-02", name:"Laptop Dell", category:"IT", location:"Office", acquired:"2025-01-15", cost: 75_000, lifeMonths: 36, method:"Straight Line", status:"Active" },
  { id:"A-003", tag:"AS-GEN-03", name:"Generator", category:"Machine", location:"Workshop", acquired:"2023-07-01", cost: 650_000, lifeMonths: 60, method:"Declining", status:"Under Repair" },
];

function monthsBetween(from:string, to:string){
  const a = new Date(from); const b = new Date(to);
  return (b.getFullYear()-a.getFullYear())*12 + (b.getMonth()-a.getMonth());
}
function depSL(cost:number, lifeMonths:number){ return cost / lifeMonths; }
function depDeclining(cost:number, life:number, monthIndex:number){
  // very simple demo: 20% declining annual -> divide by 12 per month index
  const annualRate = 0.2;
  const monthlyRate = annualRate/12;
  let nbv = cost;
  for (let i=0;i<monthIndex;i++) nbv = nbv*(1-monthlyRate);
  const prev = nbv;
  nbv = nbv*(1-monthlyRate);

  const x = life;
  life = x;
  return prev - nbv; // current month dep
 
}

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
function exportPDF(title:string, head:string[], body:any[][], file:string){
  const doc = new jsPDF({ orientation:"landscape", unit:"pt", format:"a4" });
  doc.setFont("helvetica","bold"); doc.setFontSize(14); doc.text(title, 40, 40);
  // @ts-ignore
  doc.autoTable({ head:[head], body, startY:60, styles:{fontSize:9, cellPadding:6}, headStyles:{ fillColor:[53,116,130] } });
  doc.save(file);
}
function usePager<T>(rows:T[]) {
  const [page,setPage]=useState(1);
  const [size,setSize]=useState(20);
  useEffect(()=>setPage(1),[rows]);
  const count=Math.max(1,Math.ceil(rows.length/size));
  const paged=useMemo(()=>rows.slice((page-1)*size,page*size),[rows,page,size]);
  return { page,setPage,size,setSize,count,paged };
}

export default function FixedAsset(){
  const [rows, setRows] = useState<Asset[]>(seedAssets());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<""|AssetStatus>("");
  const [cat, setCat] = useState<""|Asset["category"]>("");
  const [loc, setLoc] = useState<""|Asset["location"]>("");

  // Calculate current period dep, accumulated, NBV (demo)
  const computed = useMemo(()=> rows.map(a=>{
    const ageM = Math.max(0, monthsBetween(a.acquired, today()));
    const currDep = a.method==="Straight Line"
      ? depSL(a.cost, a.lifeMonths)
      : depDeclining(a.cost, a.lifeMonths, ageM);
    const accDep = Math.min(a.cost, (a.method==="Straight Line" ? depSL(a.cost,a.lifeMonths)*ageM : (()=> {
      let sum=0; for (let i=0;i<ageM;i++) sum += depDeclining(a.cost,a.lifeMonths,i); return sum;
    })()));
    const nbv = Math.max(0, a.cost - accDep);
    return { ...a, currDep, accDep, nbv };
  }),[rows]);

  const filtered = useMemo(()=> computed.filter(a=>{
    if (q.trim()){
      const hay = `${a.tag} ${a.name} ${a.category} ${a.location}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    if (status && a.status!==status) return false;
    if (cat && a.category!==cat) return false;
    if (loc && a.location!==loc) return false;
    return true;
  }),[computed,q,status,cat,loc]);

  const pager = usePager(filtered);

  function exportCSV(rows: typeof computed){
    const head = "Tag,Name,Category,Location,Acquired,Cost,Life(M),Method,Status,CurrDep,AccDep,NBV";
    const esc=(v:any)=>`"${String(v??"").replace(/"/g,'""')}"`;
    const lines = rows.map(a=>[
      a.tag,a.name,a.category,a.location,a.acquired,a.cost,a.lifeMonths,a.method,a.status,
      Math.round(a.currDep),Math.round(a.accDep),Math.round(a.nbv)
    ].map(esc).join(","));
    downloadText([head,...lines].join("\n"), `fixed_assets_${today()}.csv`);
  }
  function exportPDFNow(rows: typeof computed){
    const head = ["Tag","Name","Category","Location","Acquired","Cost","Life(M)","Method","Status","CurrDep","AccDep","NBV"];
    const body = rows.map(a=>[
      a.tag,a.name,a.category,a.location,a.acquired,fmt(a.cost),a.lifeMonths,a.method,a.status,
      fmt(Math.round(a.currDep)),fmt(Math.round(a.accDep)),fmt(Math.round(a.nbv))
    ]);
    exportPDF("Fixed Asset Register", head, body, "fixed_assets.pdf");
  }

  const setRow = (id:string, patch: Partial<Asset>) => {
    setRows(prev=>prev.map(a=> a.id===id ? ({...a, ...patch}) : a));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search tag/name/location…"
               className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <select value={status} onChange={e=>setStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Status: Any</option>
          <option>Active</option><option>Under Repair</option><option>Disposed</option>
        </select>
        <select value={cat} onChange={e=>setCat(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Category: Any</option>
          {["Vehicle","Machine","IT","Furniture","Building","Other"].map(c=><option key={c}>{c}</option>)}
        </select>
        <select value={loc} onChange={e=>setLoc(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Location: Any</option>
          {["Office","Workshop","Warehouse","Site"].map(l=><option key={l}>{l}</option>)}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={()=>exportCSV(filtered)} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
          <button onClick={()=>exportPDFNow(filtered)} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr>
                <th className="p-3">Tag</th>
                <th className="p-3">Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Location</th>
                <th className="p-3">Acquired</th>
                <th className="p-3 text-right">Cost</th>
                <th className="p-3 text-right">Life (M)</th>
                <th className="p-3">Method</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Curr Dep</th>
                <th className="p-3 text-right">Accum Dep</th>
                <th className="p-3 text-right">NBV</th>
              </tr>
            </thead>
            <tbody>
              {pager.paged.map(a=>(
                <tr key={a.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{a.tag}</td>
                  <td className="p-3">{a.name}</td>
                  <td className="p-3">
                    <select value={a.category} onChange={e=>setRow(a.id,{category: e.target.value as Asset["category"]})}
                            className="rounded border px-2 py-1 bg-white">
                      {["Vehicle","Machine","IT","Furniture","Building","Other"].map(c=><option key={c}>{c}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <select value={a.location} onChange={e=>setRow(a.id,{location: e.target.value as Asset["location"]})}
                            className="rounded border px-2 py-1 bg-white">
                      {["Office","Workshop","Warehouse","Site"].map(l=><option key={l}>{l}</option>)}
                    </select>
                  </td>
                  <td className="p-3">{a.acquired}</td>
                  <td className="p-3 text-right">ETB {fmt(a.cost)}</td>
                  <td className="p-3 text-right">{a.lifeMonths}</td>
                  <td className="p-3">
                    <select value={a.method} onChange={e=>setRow(a.id,{method: e.target.value as DepMethod})}
                            className="rounded border px-2 py-1 bg-white">
                      <option>Straight Line</option><option>Declining</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <select value={a.status} onChange={e=>setRow(a.id,{status: e.target.value as AssetStatus})}
                            className="rounded border px-2 py-1 bg-white">
                      <option>Active</option><option>Under Repair</option><option>Disposed</option>
                    </select>
                  </td>
                  <td className="p-3 text-right">ETB {fmt(Math.round((a as any).currDep))}</td>
                  <td className="p-3 text-right">ETB {fmt(Math.round((a as any).accDep))}</td>
                  <td className="p-3 text-right font-medium">ETB {fmt(Math.round((a as any).nbv))}</td>
                </tr>
              ))}
              {pager.paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={12}>No assets</td></tr>}
            </tbody>
          </table>
        </div>

        {/* pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <span className="text-sm text-gray-600">Rows</span>
          <select value={pager.size} onChange={e=>{pager.setSize(Number(e.target.value)); pager.setPage(1);}} className="rounded border px-2 py-1 bg-white">
            {[10,20,50,100].map(n=> <option key={n} value={n}>{n}</option>)}
          </select>
          <button disabled={pager.page===1} onClick={()=>pager.setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={pager.page===1} onClick={()=>pager.setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {pager.page} / {pager.count}</span>
          <button disabled={pager.page===pager.count} onClick={()=>pager.setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={pager.page===pager.count} onClick={()=>pager.setPage(pager.count)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>
    </div>
  );
}
