import { useMemo, useState } from "react";
import { today, uid } from "./lib/Types";

type Row = { id:string; date:string; user:string; role:string; description:string; challenges?:string; improvements?:string; urgent?:boolean };

const seed = (): Row[] => [
  { id:uid(), date:today(), user:"Proc Officer", role:"ProcurementOfficer", description:"Sent PR-001 to Finance", urgent:false },
  { id:uid(), date:today(), user:"Plant Manager", role:"PlantManager", description:"Approved Site request PR-005", urgent:true, challenges:"Budget tight" },
];

export default function ActivityLog(){
  const [rows, setRows] = useState<Row[]>(seed());
  const [q, setQ] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);

  const filtered = useMemo(()=> rows.filter(r=>{
    const hay = `${r.user} ${r.role} ${r.description} ${r.challenges||""} ${r.improvements||""}`.toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (urgentOnly && !r.urgent) return false;
    return true;
  }),[rows,q,urgentOnly]);

  const [draft, setDraft] = useState<Row>({ id:"", date:today(), user:"", role:"", description:"", urgent:false });

  const add = ()=>{
    if (!draft.user || !draft.description) return alert("User and description are required.");
    setRows(prev=>[{ ...draft, id:uid() }, ...prev]);
    setDraft({ id:"", date:today(), user:"", role:"", description:"", urgent:false });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border bg-white p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={draft.user} onChange={e=>setDraft({...draft, user:e.target.value})} placeholder="Your name" className="rounded-lg border px-3 py-2"/>
          <input value={draft.role} onChange={e=>setDraft({...draft, role:e.target.value})} placeholder="Role" className="rounded-lg border px-3 py-2"/>
          <input value={draft.description} onChange={e=>setDraft({...draft, description:e.target.value})} placeholder="What did you do?" className="rounded-lg border px-3 py-2 md:col-span-2"/>
          <input value={draft.challenges||""} onChange={e=>setDraft({...draft, challenges:e.target.value})} placeholder="Challenges (optional)" className="rounded-lg border px-3 py-2 md:col-span-2"/>
          <input value={draft.improvements||""} onChange={e=>setDraft({...draft, improvements:e.target.value})} placeholder="Improvements (optional)" className="rounded-lg border px-3 py-2 md:col-span-2"/>
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.urgent} onChange={e=>setDraft({...draft, urgent:e.target.checked})}/> Urgent</label>
          <button onClick={add} className="rounded-lg bg-[#357482] px-3 py-2 text-sm text-cyan-800">Add Log</button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search activity…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"/>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={urgentOnly} onChange={e=>setUrgentOnly(e.target.checked)}/> Urgent only</label>
      </div>

      <div className="rounded-2xl border bg-white">
        <div className="max-h-[65vh] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0"><tr><th className="p-3">Date</th><th className="p-3">User</th><th className="p-3">Role</th><th className="p-3">Description</th><th className="p-3">Challenges</th><th className="p-3">Improvements</th><th className="p-3">Urgent</th></tr></thead>
            <tbody>
              {filtered.map(r=>(
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3">{r.date}</td><td className="p-3">{r.user}</td><td className="p-3">{r.role}</td>
                  <td className="p-3">{r.description}</td><td className="p-3">{r.challenges||"—"}</td><td className="p-3">{r.improvements||"—"}</td>
                  <td className="p-3">{r.urgent? "Yes":"No"}</td>
                </tr>
              ))}
              {filtered.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No logs</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
