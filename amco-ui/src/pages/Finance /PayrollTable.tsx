// src/pages/Finance/PayrollTable.tsx
import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import clsx from "clsx";

/* ========= Shared UI bits (inline to keep this file self-contained) ========= */
const fmt = (n: number) => Number(n || 0).toLocaleString("en-ET");
const today = () => new Date().toISOString().slice(0,10);

function Toolbar({
  title, search, setSearch, right
}:{ title:string; search:string; setSearch:(v:string)=>void; right?:React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={()=>history.back()} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">← Back</button>
      <h2 className="text-xl font-semibold ml-1">{title}</h2>
      <input
        value={search}
        onChange={e=>setSearch(e.target.value)}
        placeholder="Search…"
        className="ml-auto w-full sm:w-80 rounded border px-3 py-2 text-sm"
      />
      {right}
      <a href="/finance/transactions" className="px-3 py-2 rounded-lg bg-[#357482] text-cyan-800 text-sm">All Transactions</a>
    </div>
  );
}
function Pager({page,pageCount,setPage,pageSize,setPageSize}:{page:number;pageCount:number;setPage:(n:number|((p:number)=>number))=>void;pageSize:number;setPageSize:(n:number)=>void}) {
  return (
    <div className="flex items-center justify-end gap-2 p-3 border-t bg-white">
      <span className="text-sm text-gray-600">Rows</span>
      <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border px-2 py-1 bg-white">
        {[10,20,50,100].map(n=> <option key={n} value={n}>{n}</option>)}
      </select>
      <button disabled={page===1} onClick={()=>setPage(1)} className="px-2 py-1 rounded border disabled:opacity-50">«</button>
      <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="px-2 py-1 rounded border disabled:opacity-50">‹</button>
      <span className="text-sm text-gray-600">Page {page} / {Math.max(1,pageCount)}</span>
      <button disabled={page===pageCount} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 rounded border disabled:opacity-50">›</button>
      <button disabled={page===pageCount} onClick={()=>setPage(pageCount)} className="px-2 py-1 rounded border disabled:opacity-50">»</button>
    </div>
  );
}
function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ========= Payroll tax & pension helpers (Ethiopia) ========= */
const P_EMP = 0.07;   // employee 7%
const P_EMPR = 0.11;  // employer 11%
const BRACKETS: Array<[number, number, number]> = [
  [2000, 0.00,    0],
  [4000, 0.15,  300],
  [7000, 0.20,  500],
  [10000,0.25,  850],
  [14000,0.30, 1350],
  [Infinity,0.35,2050],
];
const r2 = (n:number)=>Math.round(n*100)/100;
const incomeTax = (taxable:number) => {
  const [, rate, ded] = BRACKETS.find(([cap])=>taxable<=cap)!;
  return r2(Math.max(0, rate*taxable - ded));
};
const computeLine = (basic:number, taxableMinusPension:boolean) => {
  const empPens = r2(basic * P_EMP);
  const emprPens = r2(basic * P_EMPR);
  const taxable = taxableMinusPension ? Math.max(0, basic - empPens) : basic;
  const tax = incomeTax(taxable);
  const net = r2(basic - empPens - tax);
  return { empPens, emprPens, taxable, tax, net };
};

/* ========= Seed data (replace with API later) ========= */
type PayrollRow = {
  id: string; empId: string; name: string; dept: string; month: string; type: "Full"|"Adjustment";
  basic: number; // treat as basic salary (use your field if named differently)
};
const DEPTS = ["Admin","Finance","Procurement","Workshop","Projects","Logistics"];
function seedPayroll(n=40, month="2025-09"): PayrollRow[] {
  const rows: PayrollRow[] = [];
  for (let i=0;i<n;i++){
    const dept = DEPTS[i%DEPTS.length];
    const type = i%7===0 ? "Adjustment" : "Full";
    const basic = 9000 + (i%12)*750;
    rows.push({ id:`PRL-${i+1}`, empId:`EMP-${1000+i}`, name:`Employee ${i+1}`, dept, month, type, basic });
  }
  return rows;
}
type LeaveRow = { id:string; empId:string; name:string; dept:string; month:string; type:"Annual"|"Sick"|"Unpaid"; days:number; status:"Pending"|"Approved"|"Rejected" };
type AttendanceRow = { id:string; empId:string; name:string; dept:string; date:string; status:"Present"|"Absent"|"Late"; remarks?:string };
type LoanRow = { id:string; empId:string; name:string; dept:string; issued:string; principal:number; balance:number; installment:number; status:"Active"|"Closed" };
type IncentiveRow = { id:string; empId:string; name:string; dept:string; month:string; reason:string; amount:number; status:"Proposed"|"Approved"|"Paid" };

function seedLeave(): LeaveRow[] {
  return [
    { id:"LV-001", empId:"EMP-1001", name:"Employee 1", dept:"Finance", month:"2025-09", type:"Annual", days:3, status:"Approved" },
    { id:"LV-002", empId:"EMP-1003", name:"Employee 3", dept:"Workshop", month:"2025-09", type:"Sick", days:2, status:"Pending" },
  ];
}
function seedAttendance(): AttendanceRow[] {
  return [
    { id:"AT-0001", empId:"EMP-1001", name:"Employee 1", dept:"Finance", date:today(), status:"Present" },
    { id:"AT-0002", empId:"EMP-1002", name:"Employee 2", dept:"Admin", date:today(), status:"Late", remarks:"Traffic" },
  ];
}
function seedLoan(): LoanRow[] {
  return [
    { id:"LN-0001", empId:"EMP-1004", name:"Employee 4", dept:"Projects", issued:"2025-06-01", principal:50000, balance:30000, installment:5000, status:"Active" },
  ];
}
function seedIncentive(): IncentiveRow[] {
  return [
    { id:"IC-0001", empId:"EMP-1002", name:"Employee 2", dept:"Admin", month:"2025-09", reason:"Overtime", amount:2500, status:"Proposed" },
  ];
}

/* ========= Main component ========= */
export default function PayrollTable() {
  const [tab, setTab] = useState<"Payroll"|"Leave"|"Attendance"|"Loan"|"Incentive">("Payroll");

  // Payroll state
  const [rows] = useState<PayrollRow[]>(seedPayroll());
  const [paySearch, setPaySearch] = useState("");
  const [payDept, setPayDept] = useState<string | "">("");
  const [payType, setPayType] = useState<"" | "Full" | "Adjustment">("");
  const [payMonth, setPayMonth] = useState("2025-09");
  const [taxableMinusPension, setTaxableMinusPension] = useState(true);

  const filteredPayroll = useMemo(()=> rows.filter(r=>{
    const s = paySearch.trim().toLowerCase();
    if (s) {
      const hay = `${r.id} ${r.empId} ${r.name} ${r.dept} ${r.type}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    if (payDept && r.dept !== payDept) return false;
    if (payType && r.type !== payType) return false;
    if (payMonth && r.month !== payMonth) return false;
    return true;
  }), [rows, paySearch, payDept, payType, payMonth]);

  const [payPage, setPayPage] = useState(1);
  const [payPageSize, setPayPageSize] = useState(20);
  useEffect(()=>setPayPage(1), [paySearch, payDept, payType, payMonth]);
  const payPageCount = Math.max(1, Math.ceil(filteredPayroll.length / payPageSize));
  const payPaged = useMemo(()=> filteredPayroll.slice((payPage-1)*payPageSize, payPage*payPageSize), [filteredPayroll, payPage, payPageSize]);

  // Leave
  const [leaveRows] = useState<LeaveRow[]>(seedLeave());
  const [leaveSearch, setLeaveSearch] = useState("");
  const [leaveDept, setLeaveDept] = useState<string | "">("");
  const [leaveStatus, setLeaveStatus] = useState<""|"Pending"|"Approved"|"Rejected">("");
  const [leaveMonth, setLeaveMonth] = useState("2025-09");
  const filteredLeave = useMemo(()=> leaveRows.filter(r=>{
    const s = leaveSearch.trim().toLowerCase();
    if (s && !`${r.id} ${r.empId} ${r.name} ${r.dept} ${r.type}`.toLowerCase().includes(s)) return false;
    if (leaveDept && r.dept !== leaveDept) return false;
    if (leaveStatus && r.status !== leaveStatus) return false;
    if (leaveMonth && r.month !== leaveMonth) return false;
    return true;
  }), [leaveRows, leaveSearch, leaveDept, leaveStatus, leaveMonth]);
  const [lvPage,setLvPage]=useState(1); const [lvSize,setLvSize]=useState(20);
  useEffect(()=>setLvPage(1),[leaveSearch,leaveDept,leaveStatus,leaveMonth]);
  const lvCount=Math.max(1,Math.ceil(filteredLeave.length/lvSize));
  const lvPaged=useMemo(()=>filteredLeave.slice((lvPage-1)*lvSize,lvPage*lvSize),[filteredLeave,lvPage,lvSize]);

  // Attendance
  const [attRows] = useState<AttendanceRow[]>(seedAttendance());
  const [attSearch, setAttSearch] = useState("");
  const [attDept, setAttDept] = useState<string | "">("");
  const [attStatus, setAttStatus] = useState<""|"Present"|"Absent"|"Late">("");
  const filteredAtt = useMemo(()=> attRows.filter(r=>{
    const s=attSearch.trim().toLowerCase();
    if (s && !`${r.id} ${r.empId} ${r.name} ${r.dept}`.toLowerCase().includes(s)) return false;
    if (attDept && r.dept!==attDept) return false;
    if (attStatus && r.status!==attStatus) return false;
    return true;
  }),[attRows,attSearch,attDept,attStatus]);
  const [atPage,setAtPage]=useState(1); const [atSize,setAtSize]=useState(20);
  useEffect(()=>setAtPage(1),[attSearch,attDept,attStatus]);
  const atCount=Math.max(1,Math.ceil(filteredAtt.length/atSize));
  const atPaged=useMemo(()=>filteredAtt.slice((atPage-1)*atSize,atPage*atSize),[filteredAtt,atPage,atSize]);

  // Loan
  const [loanRows] = useState<LoanRow[]>(seedLoan());
  const [loanSearch,setLoanSearch]=useState("");
  const [loanDept,setLoanDept]=useState<string| "">("");
  const [loanStatus,setLoanStatus]=useState<""|"Active"|"Closed">("");
  const filteredLoan=useMemo(()=>loanRows.filter(r=>{
    const s=loanSearch.trim().toLowerCase();
    if (s && !`${r.id} ${r.empId} ${r.name} ${r.dept}`.toLowerCase().includes(s)) return false;
    if (loanDept && r.dept!==loanDept) return false;
    if (loanStatus && r.status!==loanStatus) return false;
    return true;
  }),[loanRows,loanSearch,loanDept,loanStatus]);
  const [lnPage,setLnPage]=useState(1); const [lnSize,setLnSize]=useState(20);
  useEffect(()=>setLnPage(1),[loanSearch,loanDept,loanStatus]);
  const lnCount=Math.max(1,Math.ceil(filteredLoan.length/lnSize));
  const lnPaged=useMemo(()=>filteredLoan.slice((lnPage-1)*lnSize,lnPage*lnSize),[filteredLoan,lnPage,lnSize]);

  // Incentive
  const [incRows] = useState<IncentiveRow[]>(seedIncentive());
  const [incSearch,setIncSearch]=useState("");
  const [incDept,setIncDept]=useState<string| "">("");
  const [incStatus,setIncStatus]=useState<""|"Proposed"|"Approved"|"Paid">("");
  const [incMonth,setIncMonth]=useState("2025-09");
  const filteredInc=useMemo(()=>incRows.filter(r=>{
    const s=incSearch.trim().toLowerCase();
    if (s && !`${r.id} ${r.empId} ${r.name} ${r.dept} ${r.reason}`.toLowerCase().includes(s)) return false;
    if (incDept && r.dept!==incDept) return false;
    if (incStatus && r.status!==incStatus) return false;
    if (incMonth && r.month!==incMonth) return false;
    return true;
  }),[incRows,incSearch,incDept,incStatus,incMonth]);
  const [icPage,setIcPage]=useState(1); const [icSize,setIcSize]=useState(20);
  useEffect(()=>setIcPage(1),[incSearch,incDept,incStatus,incMonth]);
  const icCount=Math.max(1,Math.ceil(filteredInc.length/icSize));
  const icPaged=useMemo(()=>filteredInc.slice((icPage-1)*icSize,icPage*icSize),[filteredInc,icPage,icSize]);

  /* ======== Export helpers ======== */
  function exportPayrollCSV() {
    const header = ["EmpID","Name","Dept","Month","Type","Basic","Emp Pension (7%)","Empr Pension (11%)","Taxable","Income Tax","Net"].join(",");
    const esc = (v:any)=>`"${String(v??"").replace(/"/g,'""')}"`;
    const lines = filteredPayroll.map(r=>{
      const c = computeLine(r.basic, taxableMinusPension);
      return [r.empId,r.name,r.dept,r.month,r.type,r.basic,c.empPens,c.emprPens,c.taxable,c.tax,c.net].map(esc).join(",");
    });
    downloadText([header, ...lines].join("\n"), `payroll_${payMonth}.csv`);
  }
  function exportPayrollPDF() {
    const doc = new jsPDF({ orientation:"landscape", unit:"pt", format:"a4" });
    doc.setFont("helvetica","bold"); doc.setFontSize(14);
    doc.text(`Payroll — ${payMonth}`, 40, 40);
    // @ts-ignore
    doc.autoTable({
      head: [["EmpID","Name","Dept","Month","Type","Basic","Emp Pension (7%)","Empr Pension (11%)","Taxable","Income Tax","Net"]],
      body: filteredPayroll.map(r=>{
        const c = computeLine(r.basic, taxableMinusPension);
        return [r.empId,r.name,r.dept,r.month,r.type,fmt(r.basic),fmt(c.empPens),fmt(c.emprPens),fmt(c.taxable),fmt(c.tax),fmt(c.net)];
      }),
      startY: 60,
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [53,116,130] },
      columnStyles: { 5:{halign:"right"},6:{halign:"right"},7:{halign:"right"},8:{halign:"right"},9:{halign:"right"},10:{halign:"right"} }
    });
    doc.save(`payroll_${payMonth}.pdf`);
  }

  function exportGenericCSV<T extends Record<string, any>>(rows:T[], headers:[keyof T,string][], fname:string) {
    const head = headers.map(([,label])=>label).join(",");
    const esc = (v:any)=>`"${String(v??"").replace(/"/g,'""')}"`;
    const lines = rows.map(r => headers.map(([k])=>esc(r[k])).join(","));
    downloadText([head, ...lines].join("\n"), fname);
  }

  // ===== Payroll config for leave/attendance impact =====
const [workingDays, setWorkingDays] = useState(26); // business days/month
const [absenceCountsAsUnpaid, setAbsenceCountsAsUnpaid] = useState(true);
const [penaltyPerLate, setPenaltyPerLate] = useState(50);       // ETB per late
const [penaltyPerAbsence, setPenaltyPerAbsence] = useState(200);// ETB per absence
const [maxMonthlyPenalty, setMaxMonthlyPenalty] = useState(2000);

// Build quick monthly indexes from Leave/Attendance seeds (already in this file)
const leaveIndex = useMemo(() => {
  // count UNPAID leave days by empId for selected month
  // In your real data, mark which leaves are unpaid. Here: assume "Unpaid" type is unpaid, others paid.
  const idx = new Map<string, number>();
  for (const l of leaveRows) {
    if (l.month !== payMonth) continue;
    const isUnpaid = l.type === "Unpaid";
    if (!isUnpaid) continue;
    idx.set(l.empId, (idx.get(l.empId) || 0) + l.days);
  }
  return idx;
}, [leaveRows, payMonth]);

const attIndex = useMemo(() => {
  // count late/absence events by empId for current month
  const idx = new Map<string, { late: number; absent: number }>();
  for (const a of attRows) {
    if (!a.date.startsWith(payMonth)) continue; // YYYY-MM-DD; matches month
    const cur = idx.get(a.empId) || { late: 0, absent: 0 };
    if (a.status === "Late") cur.late += 1;
    if (a.status === "Absent") cur.absent += 1;
    idx.set(a.empId, cur);
  }
  return idx;
}, [attRows, payMonth]);

// Compute adjusted basic and penalties
function withAttendanceAdjustments(row: PayrollRow) {
  const unpaidDays = leaveIndex.get(row.empId) || 0;
  const att = attIndex.get(row.empId) || { late: 0, absent: 0 };

  // Absences optionally reduce pay as unpaid (like unpaid leave)
  const unpaidAbsences = absenceCountsAsUnpaid ? att.absent : 0;

  const totalUnpaidDays = Math.min(
    workingDays,
    Math.max(0, (unpaidDays || 0) + unpaidAbsences)
  );

  // Pro-rata basic for unpaid days (before pension/tax)
  const perDay = workingDays > 0 ? row.basic / workingDays : 0;
  const adjustedBasic = Math.max(0, row.basic - perDay * totalUnpaidDays);

  // Penalties (post-tax): late + (optionally) per absence fee
  let penalty = att.late * penaltyPerLate + att.absent * penaltyPerAbsence;
  if (maxMonthlyPenalty >= 0) penalty = Math.min(penalty, maxMonthlyPenalty);

  return {
    unpaidDays: totalUnpaidDays,
    lates: att.late,
    absences: att.absent,
    adjustedBasic,
    penalty,
  };
}

  /* ========= Render ========= */
  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex gap-2">
        {(["Payroll","Leave","Attendance","Loan","Incentive"] as const).map(t=>(
          <button key={t} onClick={()=>setTab(t)}
            className={clsx("px-4 py-2 rounded-lg text-sm",
              tab===t ? "bg-[#357482] text-cyan-800" : "bg-gray-200 text-gray-800")}>
            {t}
          </button>
        ))}
      </div>

      {/* PAYROLL TABLE */}
      {tab==="Payroll" && (
        <>
          <Toolbar
            title="Payroll (Table)"
            search={paySearch}
            setSearch={setPaySearch}
            right={
              <div className="flex items-center gap-2">
                <select value={payDept} onChange={e=>setPayDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Dept: Any</option>
                  {DEPTS.map(d=><option key={d}>{d}</option>)}
                </select>
                <select value={payType} onChange={e=>setPayType(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Type: Any</option>
                  <option value="Full">Full</option>
                  <option value="Adjustment">Adjustment</option>
                </select>
                <input type="month" value={payMonth} onChange={e=>setPayMonth(e.target.value)} className="rounded border px-2 py-2 text-sm" />
                <label className="text-sm flex items-center gap-2 pl-2">
                  <input type="checkbox" checked={taxableMinusPension} onChange={e=>setTaxableMinusPension(e.target.checked)} />
                  Taxable = Basic − Employee Pension (7%)
                </label>
                <button onClick={exportPayrollCSV} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">CSV</button>
                <button onClick={exportPayrollPDF} className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm">PDF</button>
                <div className="hidden md:flex items-center gap-2 pl-2 border-l">
  <label className="text-sm text-gray-600">Working days</label>
  <input type="number" min={1} max={31} value={workingDays}
         onChange={e=>setWorkingDays(Number(e.target.value||0))}
         className="w-16 rounded border px-2 py-1 text-sm" />
  <label className="text-sm flex items-center gap-2">
    <input type="checkbox" checked={absenceCountsAsUnpaid} onChange={e=>setAbsenceCountsAsUnpaid(e.target.checked)} />
    Absence = Unpaid
  </label>
  <label className="text-sm text-gray-600">Late ETB</label>
  <input type="number" value={penaltyPerLate}
         onChange={e=>setPenaltyPerLate(Number(e.target.value||0))}
         className="w-20 rounded border px-2 py-1 text-sm" />
  <label className="text-sm text-gray-600">Absence ETB</label>
  <input type="number" value={penaltyPerAbsence}
         onChange={e=>setPenaltyPerAbsence(Number(e.target.value||0))}
         className="w-24 rounded border px-2 py-1 text-sm" />
  <label className="text-sm text-gray-600">Max Penalty</label>
  <input type="number" value={maxMonthlyPenalty}
         onChange={e=>setMaxMonthlyPenalty(Number(e.target.value||0))}
         className="w-24 rounded border px-2 py-1 text-sm" />
</div>

              </div>
              
            }
            
          />

          <div className="bg-white rounded-xl border">
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
              <thead className="bg-gray-100 sticky top-0 z-10">
  <tr>
    <th className="p-3">EmpID</th>
    <th className="p-3">Name</th>
    <th className="p-3">Dept</th>
    <th className="p-3">Month</th>
    <th className="p-3">Type</th>

    <th className="p-3 text-right">Basic</th>

    {/* NEW */}
    <th className="p-3 text-right">Unpaid Days</th>
    <th className="p-3 text-right">Lates</th>
    <th className="p-3 text-right">Absences</th>
    <th className="p-3 text-right">Adj. Basic</th>

    <th className="p-3 text-right">Emp Pension (7%)</th>
    <th className="p-3 text-right">Empr Pension (11%)</th>
    <th className="p-3 text-right">Taxable</th>
    <th className="p-3 text-right">Income Tax</th>

    {/* NEW */}
    <th className="p-3 text-right">Penalty</th>
    <th className="p-3 text-right">Net</th>
  </tr>
</thead>

                <tbody>
                {payPaged.map(r=>{
  const adj = withAttendanceAdjustments(r);
  // Pension/Tax computed on adjusted basic (pre-tax)
  const calc = computeLine(adj.adjustedBasic, taxableMinusPension);
  // Penalty is post-tax: subtract from net
  const netAfterPenalty = Math.max(0, calc.net - adj.penalty);

  return (
    <tr key={r.id} className="border-t hover:bg-gray-50">
      <td className="p-3">{r.empId}</td>
      <td className="p-3">{r.name}</td>
      <td className="p-3">{r.dept}</td>
      <td className="p-3">{r.month}</td>
      <td className="p-3">{r.type}</td>

      {/* ORIGINAL BASIC for reference */}
      <td className="p-3 text-right">ETB {fmt(r.basic)}</td>

      {/* NEW: Unpaid & Attendance */}
      <td className="p-3 text-right">{adj.unpaidDays}</td>
      <td className="p-3 text-right">{adj.lates}</td>
      <td className="p-3 text-right">{adj.absences}</td>

      {/* Adjusted Basic before tax */}
      <td className="p-3 text-right">ETB {fmt(adj.adjustedBasic)}</td>

      {/* Pension & Tax on adjusted basic */}
      <td className="p-3 text-right">ETB {fmt(calc.empPens)}</td>
      <td className="p-3 text-right">ETB {fmt(calc.emprPens)}</td>
      <td className="p-3 text-right">ETB {fmt(calc.taxable)}</td>
      <td className="p-3 text-right">ETB {fmt(calc.tax)}</td>

      {/* Post-tax penalties & final net */}
      <td className="p-3 text-right">ETB {fmt(adj.penalty)}</td>
      <td className="p-3 text-right font-medium">ETB {fmt(netAfterPenalty)}</td>
    </tr>
  );
})}

                </tbody>
                <tfoot>
  {(() => {
    const sums = filteredPayroll.reduce((a,r)=>{
      const adj = withAttendanceAdjustments(r);
      const c = computeLine(adj.adjustedBasic, taxableMinusPension);
      const netAfterPenalty = Math.max(0, c.net - adj.penalty);
      a.basic += r.basic;
      a.unpaid += adj.unpaidDays;
      a.lates += adj.lates;
      a.absences += adj.absences;
      a.adjBasic += adj.adjustedBasic;
      a.emp += c.empPens;
      a.empr += c.emprPens;
      a.taxable += c.taxable;
      a.tax += c.tax;
      a.penalty += adj.penalty;
      a.net += netAfterPenalty;
      return a;
    }, { basic:0, unpaid:0, lates:0, absences:0, adjBasic:0, emp:0, empr:0, taxable:0, tax:0, penalty:0, net:0 });

    return (
      <tr className="bg-gray-50 font-medium border-t">
        <td className="p-3" colSpan={5}>Totals (filtered)</td>
        <td className="p-3 text-right">ETB {fmt(sums.basic)}</td>

        <td className="p-3 text-right">{fmt(sums.unpaid)}</td>
        <td className="p-3 text-right">{fmt(sums.lates)}</td>
        <td className="p-3 text-right">{fmt(sums.absences)}</td>
        <td className="p-3 text-right">ETB {fmt(sums.adjBasic)}</td>

        <td className="p-3 text-right">ETB {fmt(sums.emp)}</td>
        <td className="p-3 text-right">ETB {fmt(sums.empr)}</td>
        <td className="p-3 text-right">ETB {fmt(sums.taxable)}</td>
        <td className="p-3 text-right">ETB {fmt(sums.tax)}</td>

        <td className="p-3 text-right">ETB {fmt(sums.penalty)}</td>
        <td className="p-3 text-right">ETB {fmt(sums.net)}</td>
      </tr>
    );
  })()}
</tfoot>

              </table>
            </div>
            <Pager page={payPage} pageCount={payPageCount} setPage={setPayPage} pageSize={payPageSize} setPageSize={setPayPageSize} />
          </div>
        </>
      )}

      {/* LEAVE TABLE */}
      {tab==="Leave" && (
        <>
          <Toolbar
            title="Leave"
            search={leaveSearch}
            setSearch={setLeaveSearch}
            right={
              <div className="flex items-center gap-2">
                <select value={leaveDept} onChange={e=>setLeaveDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Dept: Any</option>
                  {DEPTS.map(d=><option key={d}>{d}</option>)}
                </select>
                <select value={leaveStatus} onChange={e=>setLeaveStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Status: Any</option>
                  {["Pending","Approved","Rejected"].map(s=><option key={s}>{s}</option>)}
                </select>
                <input type="month" value={leaveMonth} onChange={e=>setLeaveMonth(e.target.value)} className="rounded border px-2 py-2 text-sm" />
                <button
                  onClick={()=>exportGenericCSV(filteredLeave,[
                    ["id","Ref"],["empId","EmpID"],["name","Name"],["dept","Dept"],["month","Month"],["type","Type"],["days","Days"],["status","Status"]
                  ], `leave_${leaveMonth}.csv`)}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm"
                >CSV</button>
              </div>
            }
          />
          <div className="bg-white rounded-xl border">
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th><th className="p-3">EmpID</th><th className="p-3">Name</th><th className="p-3">Dept</th>
                    <th className="p-3">Month</th><th className="p-3">Type</th><th className="p-3 text-right">Days</th><th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lvPaged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{r.id}</td><td className="p-3">{r.empId}</td><td className="p-3">{r.name}</td><td className="p-3">{r.dept}</td>
                      <td className="p-3">{r.month}</td><td className="p-3">{r.type}</td><td className="p-3 text-right">{r.days}</td><td className="p-3">{r.status}</td>
                    </tr>
                  ))}
                  {lvPaged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No rows</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={lvPage} pageCount={lvCount} setPage={setLvPage} pageSize={lvSize} setPageSize={setLvSize} />
          </div>
        </>
      )}

      {/* ATTENDANCE TABLE */}
      {tab==="Attendance" && (
        <>
          <Toolbar
            title="Attendance"
            search={attSearch}
            setSearch={setAttSearch}
            right={
              <div className="flex items-center gap-2">
                <select value={attDept} onChange={e=>setAttDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Dept: Any</option>
                  {DEPTS.map(d=><option key={d}>{d}</option>)}
                </select>
                <select value={attStatus} onChange={e=>setAttStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Status: Any</option>
                  {["Present","Absent","Late"].map(s=><option key={s}>{s}</option>)}
                </select>
                <button
                  onClick={()=>exportGenericCSV(filteredAtt,[
                    ["id","Ref"],["empId","EmpID"],["name","Name"],["dept","Dept"],["date","Date"],["status","Status"],["remarks","Remarks"]
                  ], `attendance_${today()}.csv`)}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm"
                >CSV</button>
              </div>
            }
          />
          <div className="bg-white rounded-xl border">
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th><th className="p-3">EmpID</th><th className="p-3">Name</th><th className="p-3">Dept</th>
                    <th className="p-3">Date</th><th className="p-3">Status</th><th className="p-3">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {atPaged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{r.id}</td><td className="p-3">{r.empId}</td><td className="p-3">{r.name}</td><td className="p-3">{r.dept}</td>
                      <td className="p-3">{r.date}</td><td className="p-3">{r.status}</td><td className="p-3">{r.remarks || "—"}</td>
                    </tr>
                  ))}
                  {atPaged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No rows</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={atPage} pageCount={atCount} setPage={setAtPage} pageSize={atSize} setPageSize={setAtSize} />
          </div>
        </>
      )}

      {/* LOAN TABLE */}
      {tab==="Loan" && (
        <>
          <Toolbar
            title="Employee Loans"
            search={loanSearch}
            setSearch={setLoanSearch}
            right={
              <div className="flex items-center gap-2">
                <select value={loanDept} onChange={e=>setLoanDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Dept: Any</option>
                  {DEPTS.map(d=><option key={d}>{d}</option>)}
                </select>
                <select value={loanStatus} onChange={e=>setLoanStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Status: Any</option>
                  {["Active","Closed"].map(s=><option key={s}>{s}</option>)}
                </select>
                <button
                  onClick={()=>exportGenericCSV(filteredLoan,[
                    ["id","Ref"],["empId","EmpID"],["name","Name"],["dept","Dept"],["issued","Issued"],["principal","Principal"],["balance","Balance"],["installment","Installment"],["status","Status"]
                  ], `loans_${today()}.csv`)}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm"
                >CSV</button>
              </div>
            }
          />
          <div className="bg-white rounded-xl border">
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th><th className="p-3">EmpID</th><th className="p-3">Name</th><th className="p-3">Dept</th>
                    <th className="p-3">Issued</th><th className="p-3 text-right">Principal</th><th className="p-3 text-right">Balance</th><th className="p-3 text-right">Installment</th><th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lnPaged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{r.id}</td><td className="p-3">{r.empId}</td><td className="p-3">{r.name}</td><td className="p-3">{r.dept}</td>
                      <td className="p-3">{r.issued}</td><td className="p-3 text-right">ETB {fmt(r.principal)}</td><td className="p-3 text-right">ETB {fmt(r.balance)}</td><td className="p-3 text-right">ETB {fmt(r.installment)}</td><td className="p-3">{r.status}</td>
                    </tr>
                  ))}
                  {lnPaged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={9}>No rows</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={lnPage} pageCount={lnCount} setPage={setLnPage} pageSize={lnSize} setPageSize={setLnSize} />
          </div>
        </>
      )}

      {/* INCENTIVE TABLE */}
      {tab==="Incentive" && (
        <>
          <Toolbar
            title="Incentives"
            search={incSearch}
            setSearch={setIncSearch}
            right={
              <div className="flex items-center gap-2">
                <select value={incDept} onChange={e=>setIncDept(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Dept: Any</option>
                  {DEPTS.map(d=><option key={d}>{d}</option>)}
                </select>
                <select value={incStatus} onChange={e=>setIncStatus(e.target.value as any)} className="rounded border px-2 py-2 text-sm bg-white">
                  <option value="">Status: Any</option>
                  {["Proposed","Approved","Paid"].map(s=><option key={s}>{s}</option>)}
                </select>
                <input type="month" value={incMonth} onChange={e=>setIncMonth(e.target.value)} className="rounded border px-2 py-2 text-sm" />
                <button
                  onClick={()=>exportGenericCSV(filteredInc,[
                    ["id","Ref"],["empId","EmpID"],["name","Name"],["dept","Dept"],["month","Month"],["reason","Reason"],["amount","Amount"],["status","Status"]
                  ], `incentives_${incMonth}.csv`)}
                  className="px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm"
                >CSV</button>
              </div>
            }
          />
          <div className="bg-white rounded-xl border">
            <div className="max-h-[70vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Ref</th><th className="p-3">EmpID</th><th className="p-3">Name</th><th className="p-3">Dept</th>
                    <th className="p-3">Month</th><th className="p-3">Reason</th><th className="p-3 text-right">Amount</th><th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {icPaged.map(r=>(
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{r.id}</td><td className="p-3">{r.empId}</td><td className="p-3">{r.name}</td><td className="p-3">{r.dept}</td>
                      <td className="p-3">{r.month}</td><td className="p-3">{r.reason}</td><td className="p-3 text-right">ETB {fmt(r.amount)}</td><td className="p-3">{r.status}</td>
                    </tr>
                  ))}
                  {icPaged.length===0 && <tr><td className="p-6 text-center text-gray-500" colSpan={8}>No rows</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={icPage} pageCount={icCount} setPage={setIcPage} pageSize={icSize} setPageSize={setIcSize} />
          </div>
        </>
      )}
    </div>
  );
}
