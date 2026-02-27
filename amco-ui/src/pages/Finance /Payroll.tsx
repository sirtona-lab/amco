import { useEffect, useMemo, useState } from "react";
import { FinanceToolbar, Modal, fmt, today } from "./_ui";
import { PrettyCard, CardGrid, StatPill } from "./_cards";
import { jsPDF } from "jspdf";
import "jspdf-autotable";

// ---------- Types ----------
type PayrollType = "Full" | "Adjustment";
type Status = "ReceivedFromHR" | "Reviewed" | "Submitted" | "MgrApproved" | "Paid" | "Archived";
const FLOW: Status[] = ["ReceivedFromHR", "Reviewed", "Submitted", "MgrApproved", "Paid", "Archived"];

type EmployeeLine = {
  id: string;
  empId: string;
  name: string;
  dept: string;
  bankAccount: string;
  gross: number;
  tax: number;
  net: number;
};

type PayrollRun = {
  id: string;              // e.g., PR-2025-09-FULL
  type: PayrollType;
  month: string;           // YYYY-MM (period)
  departments: string[];   // included departments
  lines: EmployeeLine[];   // employees
  totalNet: number;
  createdAt: string;       // date received from HR
  status: Status[];
  bankPaymentRef?: string;
  internalRef?: string;
};

// ---------- Mock seed ----------
const DEPTS = ["Admin", "Finance", "Procurement", "Workshop", "Projects", "Logistics"];
function seedRun(id: string, type: PayrollType, month: string, depts: string[], n = 8): PayrollRun {
  const lines: EmployeeLine[] = Array.from({ length: n }).map((_, i) => {
    const dept = depts[i % depts.length];
    const gross = 10_000 + (i * 700);
    const tax = Math.round(gross * 0.15);
    const net = gross - tax;
    return {
      id: `${id}-L${i + 1}`,
      empId: `EMP-${1000 + i}`,
      name: `Employee ${i + 1}`,
      dept,
      bankAccount: `1000${i}200${i}300${i}`,
      gross,
      tax,
      net,
    };
  });
  const totalNet = lines.reduce((s, l) => s + l.net, 0);
  return {
    id,
    type,
    month,
    departments: depts,
    lines,
    totalNet,
    createdAt: today(),
    status: ["ReceivedFromHR"],
  };
}

// ---------- Component ----------
export default function Payroll() {
  const [q, setQ] = useState("");
  const [type, setType] = useState<"" | PayrollType>("");
  const [status, setStatus] = useState<"" | Status>("");
  const [month, setMonth] = useState<string | "">("");
  const [dept, setDept] = useState<string | "">("");

  const [runs, setRuns] = useState<PayrollRun[]>([
    seedRun("PR-2025-09-FULL", "Full", "2025-09", DEPTS, 12),
    seedRun("PR-2025-09-ADJ", "Adjustment", "2025-09", ["Finance", "Projects"], 5),
    
  ]);

  // ---------- Filtering ----------
  const filtered = useMemo(() => {
    return runs.filter(r => {
      if (q.trim()) {
        const hay = `${r.id} ${r.type} ${r.month} ${r.departments.join(" ")}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      if (type && r.type !== type) return false;
      if (status && !r.status.includes(status)) return false;
      if (month && r.month !== month) return false;
      if (dept && !r.departments.includes(dept)) return false;
      return true;
    });
  }, [runs, q, type, status, month, dept]);

  // ---------- Pagination for cards ----------
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  useEffect(() => setPage(1), [q, type, status, month, dept]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  );

  // ---------- Modal ----------
  const [open, setOpen] = useState<PayrollRun | null>(null);
  const close = () => setOpen(null);

  // ---------- Workflow actions ----------
  const markReviewed = (id: string) => setRuns(rs => rs.map(r => r.id === id ? addStatus(r, "Reviewed") : r));
  const submitToMgr = (id: string) => setRuns(rs => rs.map(r => r.id === id ? addStatus(r, "Submitted") : r));
  const approve = (id: string) => setRuns(rs => rs.map(r => r.id === id ? addStatus(r, "MgrApproved") : r));
  const pay = (id: string, ref: string) => setRuns(rs => rs.map(r => r.id === id ? addStatus({ ...r, bankPaymentRef: ref }, "Paid") : r));
  const archive = (id: string, ref: string) => setRuns(rs => rs.map(r => r.id === id ? addStatus({ ...r, internalRef: ref }, "Archived") : r));

  // ---------- Exports ----------
  function exportBankCSV(run: PayrollRun) {
    // Bank format: Account, Name, Amount (Net)
    const header = ["Account", "Name", "Amount"].join(",");
    const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = run.lines.map(l => [l.bankAccount, l.name, l.net].map(escape).join(","));
    downloadText([header, ...lines].join("\n"), `${run.id}_BANK.csv`);
  }
  function exportInternalCSV(run: PayrollRun) {
    // Internal format: Dept, EmpID, Name, Gross, Tax, Net
    const header = ["Dept", "EmpID", "Name", "Gross", "Tax", "Net"].join(",");
    const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = run.lines.map(l => [l.dept, l.empId, l.name, l.gross, l.tax, l.net].map(escape).join(","));
    downloadText([header, ...lines].join("\n"), `${run.id}_INTERNAL.csv`);
  }
  function exportInternalPDF(run: PayrollRun) {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text(`Payroll (${run.type}) — ${run.month}`, 40, 40);
    // @ts-ignore
    doc.autoTable({
      head: [["Dept", "EmpID", "Name", "Gross", "Tax", "Net"]],
      body: run.lines.map(l => [l.dept, l.empId, l.name, fmt(l.gross), fmt(l.tax), fmt(l.net)]),
      startY: 60,
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [53, 116, 130] },
      columnStyles: { 5: { halign: "right" }, 4: { halign: "right" }, 3: { halign: "right" } }
    });
    doc.save(`${run.id}_INTERNAL.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <FinanceToolbar title="Payroll Management" search={q} setSearch={setQ} right={
        <div className="flex items-center gap-2">
          <select value={type} onChange={e=>setType(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
            <option value="">Type: Any</option>
            <option value="Full">Full</option>
            <option value="Adjustment">Adjustment</option>
          </select>
          <select value={status} onChange={e=>setStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
            <option value="">Status: Any</option>
            {FLOW.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <input type="month" value={month} onChange={e=>setMonth(e.target.value)} className="rounded border px-2 py-2 text-sm" />
          <select value={dept} onChange={e=>setDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
            <option value="">Dept: Any</option>
            {DEPTS.map(d => <option key={d}>{d}</option>)}
          </select>
        </div>
      }/>

      {/* Cards */}
      <CardGrid>
        {paged.map(run => {
         

          return (
            <PrettyCard
              key={run.id}
              onClick={() => setOpen(run)}
              title={<span>{run.type} • {run.month} • <span className="text-gray-500">{run.id}</span></span>}
              subtitle={`Departments: ${run.departments.join(", ")}`}
              amount={`Total Net: ETB ${fmt(run.totalNet)}`}
              badges={
                <>
                  <StatPill color="teal">{run.lines.length} employees</StatPill>
                  {run.status.includes("MgrApproved") ? <StatPill color="amber">Approved</StatPill> : <StatPill color="gray">Pending Approval</StatPill>}
                  {run.status.includes("Paid") ? <StatPill color="emerald">Paid</StatPill> : null}
                </>
              }
             
             
            />
          );
        })}
      </CardGrid>

      {/* Pager */}
      <div className="flex items-center justify-end gap-2">
        <span className="text-sm text-gray-600">Cards / page</span>
        <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white text-sm">
          {[6,9,12,18].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
        <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
        <span className="text-sm text-gray-600">Page {page} / {pageCount}</span>
        <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
        <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
      </div>

      {/* Modal: one payroll run */}
      {open && (
        <Modal title={`Payroll • ${open.id}`} onClose={close}>
          <div className="p-5 pt-0 space-y-4 text-sm">
            <div className="grid md:grid-cols-2 gap-3">
              <Info k="Type" v={open.type} />
              <Info k="Month" v={open.month} />
              <Info k="Departments" v={open.departments.join(", ")} />
              <Info k="Employees" v={`${open.lines.length}`} />
              <Info k="Total Net" v={`ETB ${fmt(open.totalNet)}`} />
              <Info k="Status" v={FLOW.filter(s => open.status.includes(s)).join(" → ") || "ReceivedFromHR"} />
            </div>

            {/* Actions */}
            <div className="rounded-xl border p-4 bg-gray-50 space-y-3">
              <div className="font-medium text-gray-800">Actions</div>
              <div className="flex flex-wrap gap-2">
                <button onClick={()=>markReviewed(open.id)} className="px-3 py-2 rounded-lg text-sm bg-indigo-600 text-cyan-800">Mark Reviewed</button>
                <button onClick={()=>submitToMgr(open.id)} className="px-3 py-2 rounded-lg text-sm bg-blue-600 text-cyan-800">Submit for Approval</button>
                <button onClick={()=>approve(open.id)} className="px-3 py-2 rounded-lg text-sm bg-amber-600 text-cyan-800">Manager Approve</button>
                <button onClick={()=>pay(open.id, `BANK-${Date.now()}`)} className="px-3 py-2 rounded-lg text-sm bg-emerald-600 text-cyan-800">Make Payment</button>
                <button onClick={()=>archive(open.id, `ARCH-${Date.now()}`)} className="px-3 py-2 rounded-lg text-sm bg-[#357482] text-cyan-800">Archive (Store Record)</button>
              </div>
            </div>

            {/* Export buttons */}
            <div className="rounded-xl border p-4 bg-white space-y-3">
              <div className="font-medium text-gray-800">Exports</div>
              <div className="flex flex-wrap gap-2">
                <button onClick={()=>exportBankCSV(open)} className="px-3 py-2 rounded-lg text-sm bg-gray-200 hover:bg-gray-300">
                  Export Bank CSV
                </button>
                <button onClick={()=>exportInternalCSV(open)} className="px-3 py-2 rounded-lg text-sm bg-gray-200 hover:bg-gray-300">
                  Export Internal CSV
                </button>
                <button onClick={()=>exportInternalPDF(open)} className="px-3 py-2 rounded-lg text-sm bg-gray-200 hover:bg-gray-300">
                  Export Internal PDF
                </button>
              </div>
              <p className="text-xs text-gray-500">
                Bank format contains only <b>Account, Name, Amount</b>. Internal format includes full line details for audit.
              </p>
            </div>

            {/* Lines (scroll) */}
            <div className="max-h-[50vh] overflow-auto border rounded-lg">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-2">Dept</th>
                    <th className="p-2">EmpID</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Bank Account</th>
                    <th className="p-2 text-right">Gross</th>
                    <th className="p-2 text-right">Tax</th>
                    <th className="p-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {open.lines.map(l => (
                    <tr key={l.id} className="border-t">
                      <td className="p-2">{l.dept}</td>
                      <td className="p-2">{l.empId}</td>
                      <td className="p-2">{l.name}</td>
                      <td className="p-2">{l.bankAccount}</td>
                      <td className="p-2 text-right">ETB {fmt(l.gross)}</td>
                      <td className="p-2 text-right">ETB {fmt(l.tax)}</td>
                      <td className="p-2 text-right">ETB {fmt(l.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- helpers ----------
function addStatus(run: PayrollRun, ...ss: Status[]): PayrollRun {
  const uniq = Array.from(new Set([...run.status, ...ss]));
  return { ...run, status: uniq };
}
function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function Info({ k, v }: { k: string; v: string }) {
  return <div><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v}</div></div>;
}
