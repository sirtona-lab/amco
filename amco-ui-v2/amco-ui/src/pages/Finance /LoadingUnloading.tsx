import { useMemo, useState, useEffect } from "react";
import clsx from "clsx";
import { FinanceToolbar, Modal, Badge, fmt } from "./_ui";
import { useAuth } from "../../context/AuthContext";

type Method = "Cash" | "Bank Transfer";
type LUStatus = "Requested" | "MgrApproved" | "Paid" | "ProofFiled";

type LU = {
  id: string;
  site: string;            // plant / warehouse
  requestedBy: string;     // plant manager email
  amount: number;
  purpose: string;         // loading / unloading of X
  method?: Method;
  payRef?: string;
  proof?: string;
  status: LUStatus[];
  createdAt: string;       // YYYY-MM-DD
};

const has = (r: LU, s: LUStatus) => r.status.includes(s);
const add = (r: LU, ...ss: LUStatus[]) => ({ ...r, status: Array.from(new Set([...r.status, ...ss])) });

export default function LoadingUnloading() {
  const { user } = useAuth();
  const email = user?.email ?? "";
  const isFinanceMgr = email === "finance@amco.com";     // demo gate
  const isFinanceOfficer = email === "finance@amco.com"; // same user in demo

  const [q, setQ] = useState("");
  const [rows, setRows] = useState<LU[]>([
    { id:"LU-0001", site:"Plant A", requestedBy:"plant@amco.com", amount:12000, purpose:"Unloading timber", status:["Requested"], createdAt:"2025-09-17" },
    { id:"LU-0002", site:"Plant B", requestedBy:"plant@amco.com", amount:8000,  purpose:"Loading steel bars", status:["Requested"], createdAt:"2025-09-18" },
  ]);

  const filtered = useMemo(() =>
    rows.filter(r => `${r.id} ${r.site} ${r.purpose} ${r.requestedBy}`.toLowerCase().includes(q.toLowerCase())),
    [rows, q]
  );

  // pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => setPage(1), [q]);

  const paged = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);

  const [open, setOpen] = useState<LU | null>(null);
  const [warn, setWarn] = useState("");
  const close = () => { setOpen(null); setWarn(""); };

  const approve = (id: string) => {
    if (!isFinanceMgr) return setWarn("Only Finance Manager can approve.");
    setRows(rs => rs.map(r => r.id === id ? add(r, "MgrApproved") : r));
  };

  const [method, setMethod] = useState<Method>("Bank Transfer");
  const [ref, setRef] = useState("");
  const pay = (id: string) => {
    if (!isFinanceOfficer) return setWarn("Only Finance Officer can pay.");
    setRows(rs => rs.map(r => r.id === id ? add({ ...r, method, payRef: ref }, "Paid") : r));
  };

  const [proof, setProof] = useState("");
  const fileProof = (id: string) => {
    if (!isFinanceOfficer) return setWarn("Only Finance Officer can file proof.");
    setRows(rs => rs.map(r => r.id === id ? add({ ...r, proof }, "ProofFiled") : r));
  };

  return (
    <div className="space-y-6">
      <FinanceToolbar title="Loading & Unloading" search={q} setSearch={setQ} />

      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">Ref</th>
                <th className="p-3">Site</th>
                <th className="p-3">Purpose</th>
                <th className="p-3">Requested By</th>
                <th className="p-3">Created</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r => (
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.site}</td>
                  <td className="p-3">{r.purpose}</td>
                  <td className="p-3">{r.requestedBy}</td>
                  <td className="p-3">{r.createdAt}</td>
                  <td className="p-3 text-right">ETB {fmt(r.amount)}</td>
                  <td className="p-3 space-x-1">
                    <Badge ok={has(r,"Requested")} label="Requested" />
                    <Badge ok={has(r,"MgrApproved")} label="Approved" />
                    <Badge ok={has(r,"Paid")} label="Paid" />
                    <Badge ok={has(r,"ProofFiled")} label="Proof" />
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={()=>setOpen(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No records</td></tr>}
            </tbody>
          </table>
        </div>

        {/* pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <span className="text-sm text-gray-600">Rows</span>
          <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white">
            {[10,20,50].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {page} / {Math.max(1,Math.ceil(filtered.length/pageSize))}</span>
          <button disabled={page>=Math.ceil(filtered.length/pageSize)} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={page>=Math.ceil(filtered.length/pageSize)} onClick={()=>setPage(Math.max(1,Math.ceil(filtered.length/pageSize)))} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>

      {open && (
        <Modal title={`Loading/Unloading • ${open.id}`} onClose={close}>
          {warn && (
            <div className="mx-5 mt-4 bg-amber-50 border border-amber-300 text-amber-800 px-3 py-2 rounded-lg text-sm">
              {warn}
            </div>
          )}
          <div className="p-5 pt-0 space-y-3 text-sm">
            <div className="grid sm:grid-cols-2 gap-3">
              <Info k="Site" v={open.site} /><Info k="Purpose" v={open.purpose} />
              <Info k="Requested By" v={open.requestedBy} /><Info k="Amount" v={`ETB ${fmt(open.amount)}`} />
              <Info k="Created" v={open.createdAt} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>approve(open.id)} disabled={!isFinanceMgr}
                className={clsx("px-3 py-2 rounded-lg text-sm", isFinanceMgr ? "bg-amber-600 text-cyan-800":"bg-gray-300 text-gray-600 cursor-not-allowed")}>
                Approve
              </button>
              <div className="flex items-center gap-2">
                <button onClick={()=>pay(open.id)} disabled={!isFinanceOfficer}
                  className={clsx("px-3 py-2 rounded-lg text-sm", isFinanceOfficer ? "bg-emerald-600 text-cyan-800":"bg-gray-300 text-gray-600 cursor-not-allowed")}>
                  Pay
                </button>
                <select value={method} onChange={e=>setMethod(e.target.value as Method)} className="rounded border px-2 py-1 text-sm bg-white">
                  {["Cash","Bank Transfer"].map(m => <option key={m}>{m}</option>)}
                </select>
                <input placeholder="Payment Ref" className="rounded border px-2 py-1 text-sm" value={ref} onChange={e=>setRef(e.target.value)} />
              </div>
              <div className="flex items-center gap-2">
                <button onClick={()=>fileProof(open.id)} disabled={!isFinanceOfficer}
                  className={clsx("px-3 py-2 rounded-lg text-sm", isFinanceOfficer ? "bg-indigo-600 text-cyan-800":"bg-gray-300 text-gray-600 cursor-not-allowed")}>
                  File Proof
                </button>
                <input placeholder="Proof ref / URL" className="rounded border px-2 py-1 text-sm" value={proof} onChange={e=>setProof(e.target.value)} />
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return <div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>;
}
