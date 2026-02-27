import { useMemo, useState } from "react";
import clsx from "clsx";
import { Badge, Modal, fmt } from "./_ui";
import { useAuth } from "../../context/AuthContext";
import { FinanceToolbar } from "./_ui";

type PayMethod = "Cash" | "Bank Transfer" | "Cheque";
type Status = "Requested" | "Validated" | "MgrAuthorized" | "Paid" | "PostedAP" | "VisibleToPlant";

type SubReq = {
  id: string;
  hasAgreement: boolean;
  subcontractor: string;
  workDesc: string;
  plantManager: string;
  contractNo?: string; // for “with agreement”
  contractAmount?: number;
  requestAmount: number;
  paymentMethod?: PayMethod;
  payRef?: string;
  postedAP?: boolean;
  status: Status[];
  createdAt: string;
};

const has = (r: SubReq, s: Status) => r.status.includes(s);
const add = (r: SubReq, ...ss: Status[]) => ({ ...r, status: Array.from(new Set([...r.status, ...ss])) });

export default function Subcontractors() {
  const { user } = useAuth();
  const email = user?.email ?? "";
  const isFinanceOfficer = email === "finance@amco.com";
  const isFinanceManager = email === "finance@amco.com"; // demo gate
  //const canFinance = isFinanceOfficer || isFinanceManager;
  

  const [tab, setTab] = useState<"with"|"without">("with");
  const [warning, setWarning] = useState("");

  const [rows, setRows] = useState<SubReq[]>([
    { id:"SC-0001", hasAgreement:true, subcontractor:"ABC Concrete", workDesc:"Slab pour Zone-B",
      plantManager:"plant@amco.com", contractNo:"AGR-2201", contractAmount:480000,
      requestAmount:225000, status:["Requested"], createdAt:"2025-09-17" },
    { id:"SC-0002", hasAgreement:false, subcontractor:"Mekedonia Welding", workDesc:"Gate welding repair",
      plantManager:"plant@amco.com", requestAmount:18000, status:["Requested"], createdAt:"2025-09-18" },
  ]);

  // filters for the LIST (search + agreement toggle)
  const [q, setQ] = useState("");
  const filtered = rows.filter(r => {
    if (tab === "with" && !r.hasAgreement) return false;
    if (tab === "without" && r.hasAgreement) return false;
    const hay = `${r.id} ${r.subcontractor} ${r.workDesc} ${r.contractNo ?? ""}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  // pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = useMemo(() => filtered.slice((page-1)*pageSize, page*pageSize), [filtered, page, pageSize]);

  // modal
  const [open, setOpen] = useState<SubReq|null>(null);
  const close = () => { setOpen(null); setWarning(""); };

  // actions
  const validateAgainstContract = (id: string) => {
    if (!isFinanceOfficer) return setWarning("Only Finance Officer validates against contract.");
    setRows(rs => rs.map(r => r.id===id ? add(r,"Validated") : r));
  };
  const authorizePayment = (id: string, method: PayMethod, ref: string) => {
    if (!isFinanceManager) return setWarning("Only Finance Manager authorizes payment.");
    setRows(rs => rs.map(r => r.id===id ? add({ ...r, paymentMethod:method, payRef:ref }, "MgrAuthorized","Paid") : r));
  };
  const postToAP = (id: string) => {
    if (!isFinanceManager) return setWarning("Only Finance Manager records in Accounts Payable.");
    setRows(rs => rs.map(r => r.id===id ? add({ ...r, postedAP:true }, "PostedAP") : r));
  };
  const markVisibleToPlant = (id: string) => {
    setRows(rs => rs.map(r => r.id===id ? add(r, "VisibleToPlant") : r));
  };

  return (
    <div className="space-y-6">
        <FinanceToolbar
    title={tab === "with" ? "Subcontractors — With Agreement" : "Subcontractors — Without Agreement"}
    search={q}
    setSearch={(v) => { setQ(v); setPage(1); }}
    
  />
      <div className="flex items-center gap-2">
        <button onClick={()=>{setTab("with"); setPage(1);}}
          className={clsx("px-4 py-2 rounded-lg text-sm", tab==="with" ? "bg-[#357482] text-cyan-800":"bg-gray-200")}>
          With Agreement
        </button>
        <button onClick={()=>{setTab("without"); setPage(1);}}
          className={clsx("px-4 py-2 rounded-lg text-sm", tab==="without" ? "bg-[#357482] text-cyan-800":"bg-gray-200")}>
          Without Agreement
        </button>
        <input value={q} onChange={e=>{setQ(e.target.value); setPage(1);}}
               placeholder="Search subcontractor / PO / contract…" className="ml-auto rounded border px-3 py-2 text-sm" />
      </div>

      <div className="bg-white rounded-xl border">
        <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Subcontractor</th>
                <th className="p-3">Work</th>
                <th className="p-3">Contract</th>
                <th className="p-3">Requested</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(r => (
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{r.id}</td>
                  <td className="p-3">{r.subcontractor}<div className="text-xs text-gray-500">{r.plantManager}</div></td>
                  <td className="p-3">{r.workDesc}</td>
                  <td className="p-3">{r.hasAgreement ? (r.contractNo ?? "—") : <span className="text-amber-700">No Agreement</span>}</td>
                  <td className="p-3">ETB {fmt(r.requestAmount)}</td>
                  <td className="p-3 space-x-1">
                    <Badge ok={has(r,"Requested")} label="Req" />
                    <Badge ok={has(r,"Validated")} label="Validated" />
                    <Badge ok={has(r,"MgrAuthorized")} label="Authorized" />
                    <Badge ok={has(r,"Paid")} label="Paid" />
                    <Badge ok={has(r,"PostedAP")} label="AP" />
                    <Badge ok={has(r,"VisibleToPlant")} label="Plant OK" />
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={()=>setOpen(r)} className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800">View</button>
                  </td>
                </tr>
              ))}
              {paged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No records</td></tr>}
            </tbody>
          </table>
        </div>

        {/* pager */}
        <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
          <span className="text-sm text-gray-600">Rows</span>
          <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}}
                  className="rounded border px-2 py-1 bg-white">
            {[10,20,50].map(n=> <option key={n} value={n}>{n}</option>)}
          </select>
          <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
          <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
          <span className="text-sm text-gray-600">Page {page} / {pageCount}</span>
          <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
          <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
        </div>
      </div>

      {/* modal */}
      {open && (
        <Modal title={`Subcontractor • ${open.id}`} onClose={close}>
          {warning && (
            <div className="mx-5 my-4 flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-800 px-3 py-2 rounded-lg text-sm">
              <span className="mt-0.5">⚠️</span><div className="flex-1">{warning}</div>
              <button onClick={()=>setWarning("")} className="text-amber-800/70 hover:text-amber-900 text-xs">Dismiss</button>
            </div>
          )}
          <div className="p-5 pt-0 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Info k="Subcontractor" v={open.subcontractor} />
              <Info k="Plant Manager" v={open.plantManager} />
              <Info k="Agreement" v={open.hasAgreement ? open.contractNo ?? "Yes" : "No"} />
              <Info k="Request Amount" v={`ETB ${fmt(open.requestAmount)}`} />
              {open.contractAmount ? <Info k="Contract Amount" v={`ETB ${fmt(open.contractAmount)}`} /> : null}
              <Info k="Created" v={open.createdAt} />
            </div>

            {/* actions in sequence */}
            <div className="flex flex-wrap gap-2">
              <button onClick={()=>validateAgainstContract(open.id)} disabled={!isFinanceOfficer}
                className={clsx("px-3 py-2 rounded-lg text-sm",
                  isFinanceOfficer ? "bg-indigo-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed")}>
                Validate vs Contract
              </button>

              <Authorize onAuthorize={(method,ref)=>authorizePayment(open.id, method, ref)} disabled={!isFinanceManager} />

              <button onClick={()=>postToAP(open.id)} disabled={!isFinanceManager}
                className={clsx("px-3 py-2 rounded-lg text-sm",
                  isFinanceManager ? "bg-teal-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed")}>
                Record in Accounts Payable
              </button>

              <button onClick={()=>markVisibleToPlant(open.id)} className="px-3 py-2 rounded-lg text-sm bg-[#357482] text-cyan-800">
                Mark Visible to Plant Manager
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Info({k,v}:{k:string; v:string}){ return (
  <div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>
);}
function Authorize({ onAuthorize, disabled }:{ onAuthorize:(m: "Cash"|"Bank Transfer"|"Cheque", ref:string)=>void; disabled:boolean }) {
  const [m,setM]=useState<"Cash"|"Bank Transfer"|"Cheque">("Bank Transfer");
  const [ref,setRef]=useState("");
  return (
    <div className="flex items-center gap-2">
      <button onClick={()=>onAuthorize(m,ref)} disabled={disabled}
        className={clsx("px-3 py-2 rounded-lg text-sm",
         !disabled ? "bg-emerald-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed")}>
        Authorize & Pay
      </button>
      <select value={m} onChange={(e)=>setM(e.target.value as any)} className="rounded border px-2 py-1 text-sm bg-white">
        {["Cash","Bank Transfer","Cheque"].map(p=><option key={p}>{p}</option>)}
      </select>
      <input placeholder="Payment Ref" value={ref} onChange={e=>setRef(e.target.value)}
             className="rounded border px-2 py-1 text-sm" />
    </div>
  );
}
