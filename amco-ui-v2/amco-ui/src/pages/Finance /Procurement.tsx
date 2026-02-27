import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { useAuth } from "../../context/AuthContext";
import "jspdf-autotable";


/* ---------------- Types ---------------- */
type ItemStatus =
  | "ApprovedByProc"
  | "BudgetConfirmed"
  | "FinanceApproved"
  | "Paid"
  | "ReceiptConfirmed"
  | "LedgerPosted"
  | "ScheduledAP"
  | "GRNConfirmed";

type PaymentType = "Cash" | "Bank Transfer" | "Cheque" | "Credit";

type POItem = {
  id: string;
  sku?: string;
  desc: string;
  qty: number;
  estPrice: number;
  actualPrice?: number;
  vendor: string;
  paymentType?: PaymentType;
  creditTermsDays?: number;
  dueDate?: string;
  paymentRef?: string;
  receiptRef?: string;
  grnNo?: string;
  grnDate?: string;
  status: ItemStatus[];
  notes?: string;
};

type PurchaseOrder = {
  id: string; // PO number
  project?: string; // field
  department?: string; // office
  raisedBy: string;
  approvedByProc: string;
  budgetBucket: string;
  budgetAvailable: number;
  createdAt: string; // YYYY-MM-DD
  vendorSummary?: string;
  items: POItem[];
};

type ListFilters = {
  q: string;
  bucket: string;
  vendor: string;
  payment: "" | PaymentType;
  dateFrom?: string;
  dateTo?: string;
  estMin?: number | "";
  estMax?: number | "";
  actMin?: number | "";
  actMax?: number | "";
  hasCredit?: boolean;
  hasUnpaid?: boolean;
};

/* ---------------- Utils ---------------- */
const fmt = (n: number) => n.toLocaleString("en-ET");
const today = () => new Date().toISOString().slice(0, 10);
const nextDate = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const Chip = ({ ok, label }: { ok: boolean; label: string }) => (
  <span
    className={clsx(
      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
      ok ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"
    )}
  >
    {label}
  </span>
);
const has = (i: POItem, s: ItemStatus) => i.status.includes(s);
const addStatus = (i: POItem, ...sts: ItemStatus[]) => {
  const next = new Set(i.status);
  sts.forEach((s) => next.add(s));
  return { ...i, status: Array.from(next) };
};
const within = (n: number, min?: number | "", max?: number | "") => {
  if (min !== "" && Number.isFinite(min) && n < Number(min)) return false;
  if (max !== "" && Number.isFinite(max) && n > Number(max)) return false;
  return true;
};
const dateInRange = (date: string, from?: string, to?: string) => {
  if (!from && !to) return true;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
};

/* ---------------- Page ---------------- */
export default function Procurement() {
  const { user } = useAuth();
  const canFinance = (user?.email ?? "") === "finance@amco.com";

  const [tab, setTab] = useState<"project" | "office">("project");

  // Seed data (replace with API later)
  const [projectPOs, setProjectPOs] = useState<PurchaseOrder[]>([
    {
      id: "PO-PRJ-0001",
      project: "Project A",
      raisedBy: "procurement@amco.com",
      approvedByProc: "head.proc@amco.com",
      budgetBucket: "Project A",
      budgetAvailable: 45_000,
      createdAt: "2025-09-15",
      vendorSummary: "Addis Wood PLC",
      items: [
        {
          id: "L-1001",
          sku: "I-1001",
          desc: "Plywood 18mm",
          qty: 50,
          estPrice: 2500,
          actualPrice: 2550,
          vendor: "Addis Wood PLC",
          status: ["ApprovedByProc"],
          paymentType: "Cheque",
          paymentRef: "CDGHJSd",
          grnNo: "12345",
          grnDate: "2025-09-18",
          notes: "Urgent",
        },
        {
          id: "L-1002",
          sku: "I-1002",
          desc: "Screws Box",
          qty: 80,
          estPrice: 300,
          actualPrice: 0,
          vendor: "Hardware Hub",
          status: ["ApprovedByProc"],
          paymentType: "Cheque",
        },
      ],
    },
    {
      id: "PO-PRJ-0002",
      project: "Project B",
      raisedBy: "procurement@amco.com",
      approvedByProc: "head.proc@amco.com",
      budgetBucket: "Project B",
      budgetAvailable: 180_000,
      createdAt: "2025-09-16",
      vendorSummary: "Multiple Vendors",
      items: [
        {
          id: "L-1101",
          desc: "Paint 20L",
          qty: 20,
          estPrice: 1500,
          vendor: "Colors Ltd",
          status: ["ApprovedByProc"],
          paymentType: "Credit",
        },
      ],
    },
    {
        id: "PO-PRJ-0003",
        project: "Project A",
        raisedBy: "procurement@amco.com",
        approvedByProc: "head.proc@amco.com",
        budgetBucket: "Project A",
        budgetAvailable: 45_000,
        createdAt: "2025-09-15",
        vendorSummary: "Addis Wood PLC",
        items: [
          {
            id: "L-1001",
            sku: "I-1001",
            desc: "Plywood 18mm",
            qty: 50,
            estPrice: 2500,
            actualPrice: 2550,
            vendor: "Addis Wood PLC",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
            paymentRef: "CDGHJSd",
            grnNo: "12345",
            grnDate: "2025-09-18",
            notes: "Urgent",
          },
          {
            id: "L-1002",
            sku: "I-1002",
            desc: "Screws Box",
            qty: 80,
            estPrice: 300,
            actualPrice: 0,
            vendor: "Hardware Hub",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
          },
        ],
      },
      {
        id: "PO-PRJ-0004",
        project: "Project A",
        raisedBy: "procurement@amco.com",
        approvedByProc: "head.proc@amco.com",
        budgetBucket: "Project A",
        budgetAvailable: 45_000,
        createdAt: "2025-09-15",
        vendorSummary: "Addis Wood PLC",
        items: [
          {
            id: "L-1001",
            sku: "I-1001",
            desc: "Plywood 18mm",
            qty: 50,
            estPrice: 2500,
            actualPrice: 2550,
            vendor: "Addis Wood PLC",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
            paymentRef: "CDGHJSd",
            grnNo: "12345",
            grnDate: "2025-09-18",
            notes: "Urgent",
          },
          {
            id: "L-1002",
            sku: "I-1002",
            desc: "Screws Box",
            qty: 80,
            estPrice: 300,
            actualPrice: 0,
            vendor: "Hardware Hub",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
          },
        ],
      },
      {
        id: "PO-PRJ-0005",
        project: "Project A",
        raisedBy: "procurement@amco.com",
        approvedByProc: "head.proc@amco.com",
        budgetBucket: "Project A",
        budgetAvailable: 45_000,
        createdAt: "2025-09-15",
        vendorSummary: "Addis Wood PLC",
        items: [
          {
            id: "L-1001",
            sku: "I-1001",
            desc: "Plywood 18mm",
            qty: 50,
            estPrice: 2500,
            actualPrice: 2550,
            vendor: "Addis Wood PLC",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
            paymentRef: "CDGHJSd",
            grnNo: "12345",
            grnDate: "2025-09-18",
            notes: "Urgent",
          },
          {
            id: "L-1002",
            sku: "I-1002",
            desc: "Screws Box",
            qty: 80,
            estPrice: 300,
            actualPrice: 0,
            vendor: "Hardware Hub",
            status: ["ApprovedByProc"],
            paymentType: "Cheque",
          },
        ],
      },
  ]);

  const [officePOs, setOfficePOs] = useState<PurchaseOrder[]>([
    {
      id: "PO-OFF-0101",
      department: "Office Ops",
      raisedBy: "office.manager@amco.com",
      approvedByProc: "procurement@amco.com",
      budgetBucket: "Office Ops",
      budgetAvailable: 120_000,
      createdAt: "2025-09-14",
      vendorSummary: "Tech Supplies",
      items: [
        {
          id: "L-2001",
          sku: "I-2001",
          desc: "Printer Toner",
          qty: 6,
          estPrice: 2000,
          vendor: "Tech Supplies",
          status: ["ApprovedByProc"],
          paymentType: "Bank Transfer",
        },
        {
          id: "L-2002",
          sku: "I-2002",
          desc: "Office Chairs",
          qty: 10,
          estPrice: 4500,
          vendor: "Furniture Market",
          status: ["ApprovedByProc"],
          paymentType: "Credit",
        },
      ],
    },
  ]);

  const POs = tab === "project" ? projectPOs : officePOs;
  const setPOs = tab === "project" ? setProjectPOs : setOfficePOs;

  /* ---------- Totals (for list & filters) ---------- */
  const poTotals = useMemo(() => {
    const map: Record<
      string,
      { est: number; act: number; vendors: Set<string>; hasCredit: boolean; unpaidCount: number }
    > = {};
    POs.forEach((po) => {
      let est = 0,
        act = 0,
        hasCredit = false,
        unpaid = 0;
      const vset = new Set<string>();
      po.items.forEach((i) => {
        est += i.estPrice * i.qty;
        act += (i.actualPrice ?? 0) * i.qty;
        vset.add(i.vendor);
        if (i.paymentType === "Credit") hasCredit = true;
        if (!has(i, "Paid")) unpaid++;
      });
      map[po.id] = { est, act, vendors: vset, hasCredit, unpaidCount: unpaid };
    });
    return map;
  }, [POs]);

  /* ---------- Global list filters ---------- */
  const [filters, setFilters] = useState<ListFilters>({
    q: "",
    bucket: "",
    vendor: "",
    payment: "",
    dateFrom: undefined,
    dateTo: undefined,
    estMin: "",
    estMax: "",
    actMin: "",
    actMax: "",
    hasCredit: false,
    hasUnpaid: false,
  });

  const [qInput, setQInput] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => ({ ...f, q: qInput })), 200);
    return () => clearTimeout(t);
  }, [qInput]);

  const filteredPOs = useMemo(() => {
    return POs.filter((po) => {
      const t = poTotals[po.id];
      const q = filters.q.toLowerCase().trim();
      if (q) {
        const hay = `${po.id} ${po.project ?? ""} ${po.department ?? ""} ${po.vendorSummary ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.bucket && po.budgetBucket !== filters.bucket) return false;
      if (filters.vendor && !Array.from(t.vendors).some((v) => v.toLowerCase().includes(filters.vendor.toLowerCase())))
        return false;
      if (filters.payment) {
        const any = po.items.some((i) => i.paymentType === filters.payment);
        if (!any) return false;
      }
      if (!within(t.est, filters.estMin, filters.estMax)) return false;
      if (!within(t.act, filters.actMin, filters.actMax)) return false;
      if (filters.hasCredit && !t.hasCredit) return false;
      if (filters.hasUnpaid && t.unpaidCount === 0) return false;
      if (!dateInRange(po.createdAt, filters.dateFrom, filters.dateTo)) return false;
      return true;
    });
  }, [POs, poTotals, filters]);

  // --- Pagination for PO LIST ---
const [page, setPage] = useState(1);
const [pageSize, setPageSize] = useState(20);

const pageCount = Math.max(1, Math.ceil(filteredPOs.length / pageSize));
const pagedPOs = useMemo(
  () => filteredPOs.slice((page - 1) * pageSize, page * pageSize),
  [filteredPOs, page, pageSize]
);

// Reset to page 1 whenever filters change
useEffect(() => { setPage(1); }, [filters, tab]);


  /* ---------- Modal (items viewer + actions) ---------- */
  const [openPO, setOpenPO] = useState<PurchaseOrder | null>(null);
  const [warning, setWarning] = useState("");
  const [selectedRows, setSelectedRows] = useState<Record<string, boolean>>({}); // items selection (modal)
  const anySelected = openPO?.items.some((i) => selectedRows[i.id]) ?? false;

  const [payForm, setPayForm] = useState({ type: "Bank Transfer" as PaymentType, ref: "", date: today() });
  const [apForm, setApForm] = useState({ terms: 30, due: "" });
  const [grnForm, setGrnForm] = useState({ no: "", date: today() });

  const closeModal = () => {
    setOpenPO(null);
    setSelectedRows({});
    setWarning("");
  };

  const confirmBudgetAndApprove = (poId: string) => {
    if (!canFinance) return setWarning("Only Finance can confirm budget & approve.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const need = po.items.reduce((n, it) => n + (it.actualPrice ?? it.estPrice) * it.qty, 0);
        if (need > po.budgetAvailable) {
          setWarning(
            `Insufficient budget in "${po.budgetBucket}". Need ETB ${fmt(need)} vs Avail ETB ${fmt(po.budgetAvailable)}.`
          );
          return po;
        }
        const items = po.items.map((i) => addStatus(i, "BudgetConfirmed", "FinanceApproved"));
        return { ...po, items, budgetAvailable: po.budgetAvailable - need };
      })
    );
    setWarning("");
  };

  const doPay = (poId: string) => {
    if (!canFinance) return setWarning("Only Finance can make payments.");
    if (!anySelected) return setWarning("Select at least one item to pay.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const items = po.items.map((i) =>
          selectedRows[i.id] && has(i, "FinanceApproved")
            ? addStatus({ ...i, paymentType: payForm.type, paymentRef: payForm.ref }, "Paid")
            : i
        );
        return { ...po, items };
      })
    );
    setSelectedRows({});
  };

  const confirmReceipts = (poId: string) => {
    if (!canFinance) return setWarning("Only Finance can confirm receipts.");
    if (!anySelected) return setWarning("Select at least one paid item.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const items = po.items.map((i) => (selectedRows[i.id] && has(i, "Paid") ? addStatus(i, "ReceiptConfirmed") : i));
        return { ...po, items };
      })
    );
    setSelectedRows({});
    setWarning("");
  };

  const postLedger = (poId: string) => {
    if (!canFinance) return setWarning("Only Finance can post to Ledger.");
    if (!anySelected) return setWarning("Select at least one item to post.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const items = po.items.map((i) =>
          selectedRows[i.id] && has(i, "ReceiptConfirmed") ? addStatus(i, "LedgerPosted") : i
        );
        return { ...po, items };
      })
    );
    setSelectedRows({});
  };

  const scheduleAP = (poId: string) => {
    if (!canFinance) return setWarning("Only Finance can schedule AP.");
    if (!anySelected) return setWarning("Select at least one Credit item.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const items = po.items.map((i) => {
          if (!selectedRows[i.id] || i.paymentType !== "Credit") return i;
          const due = apForm.due || nextDate(apForm.terms);
          return addStatus({ ...i, creditTermsDays: apForm.terms, dueDate: due }, "ScheduledAP");
        });
        return { ...po, items };
      })
    );
    setSelectedRows({});
  };

  const confirmGRN = (poId: string) => {
    if (!anySelected) return setWarning("Select at least one item for GRN.");
    setPOs((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const items = po.items.map((i) =>
          selectedRows[i.id] ? addStatus({ ...i, grnNo: grnForm.no, grnDate: grnForm.date }, "GRNConfirmed") : i
        );
        return { ...po, items };
      })
    );
    setSelectedRows({});
  };
  function exportPOsToCSV(rows: PurchaseOrder[], totals: Record<string, { est: number; act: number }>) {
    const header = [
      "PO",
      "Project/Department",
      "Budget Bucket",
      "Budget Avail",
      "Vendors",
      "Created",
      "Est T.Price",
      "Actual T.Price",
    ];
  
    const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  
    const lines = rows.map(po => {
      const t = totals[po.id] ?? { est: 0, act: 0 };
      const label = po.project ?? po.department ?? "";
      const vendors = Array.from(
        new Set(po.items.map(i => i.vendor))
      ).join("; ");
  
      return [
        po.id,
        label,
        po.budgetBucket,
        po.budgetAvailable,
        vendors,
        po.createdAt,
        t.est,
        t.act,
      ].map(escape).join(",");
    });
  
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `purchase_orders_${today()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  
  
    
  /* ---------- UI ---------- */
  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("project")}
          className={clsx(
            "px-4 py-2 rounded-lg text-sm",
            tab === "project" ? "bg-gray-400 text-cyan-800" : "bg-gray-200 text-black"
          )}
        >
          Workshop
        </button>
        <button
          onClick={() => setTab("office")}
          className={clsx("px-4 py-2 rounded-lg text-sm", tab === "office" ? "bg-[#357482] text-cyan-800" : "bg-gray-200 text-black")}
        >
          Office
        </button>
      </div>

      {/* Toolbar: export + page size + count */}
<div className="flex flex-wrap items-center gap-2">
 
 

  <div className="ml-auto flex items-center gap-2 text-sm">
  <button
    onClick={() => exportPOsToCSV(pagedPOs, poTotals)}
    className="px-3 py-2 rounded bg-gray-200 hover:bg-gray-300 text-sm"
  >
    Export CSV
  </button>
    <span className="text-gray-600">Rows / page</span>
    <select
      value={pageSize}
      onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
      className="rounded border px-2 py-1 bg-white"
    >
      {[10, 20, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
    </select>
    <span className="text-gray-600">
      Showing <b>{pagedPOs.length}</b> of <b>{filteredPOs.length}</b>
    </span>
  </div>
</div>


      {/* Global filter bar (for the PO LIST) */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <div className="grid lg:grid-cols-6 md:grid-cols-3 grid-cols-1 gap-3">
          <div className="lg:col-span-2">
            <label className="text-xs text-gray-500">Search</label>
            <input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search PO / project / department / vendor…"
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Budget Bucket</label>
            <select
              value={filters.bucket}
              onChange={(e) => setFilters((f) => ({ ...f, bucket: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 bg-white"
            >
              <option value="">Any</option>
              {Array.from(new Set(POs.map((p) => p.budgetBucket))).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">Vendor contains</label>
            <input
              value={filters.vendor}
              onChange={(e) => setFilters((f) => ({ ...f, vendor: e.target.value }))}
              placeholder="Vendor…"
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Payment Type</label>
            <select
              value={filters.payment}
              onChange={(e) => setFilters((f) => ({ ...f, payment: e.target.value as PaymentType | "" }))}
              className="w-full rounded-lg border px-3 py-2 bg-white"
            >
              <option value="">Any</option>
              {["Cash", "Bank Transfer", "Cheque", "Credit"].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">From</label>
            <input
              type="date"
              value={filters.dateFrom || ""}
              onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value || undefined }))}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">To</label>
            <input
              type="date"
              value={filters.dateTo || ""}
              onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value || undefined }))}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-4 grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-gray-500">Est. Min</label>
            <input
              type="number"
              value={filters.estMin as number | ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, estMin: e.target.value === "" ? "" : Number(e.target.value) }))
              }
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Est. Max</label>
            <input
              type="number"
              value={filters.estMax as number | ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, estMax: e.target.value === "" ? "" : Number(e.target.value) }))
              }
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Act. Min</label>
            <input
              type="number"
              value={filters.actMin as number | ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, actMin: e.target.value === "" ? "" : Number(e.target.value) }))
              }
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">Act. Max</label>
            <input
              type="number"
              value={filters.actMax as number | ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, actMax: e.target.value === "" ? "" : Number(e.target.value) }))
              }
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!filters.hasCredit}
              onChange={(e) => setFilters((f) => ({ ...f, hasCredit: e.target.checked }))}
            />
            Show only POs with Credit lines
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!filters.hasUnpaid}
              onChange={(e) => setFilters((f) => ({ ...f, hasUnpaid: e.target.checked }))}
            />
            Show only POs with Unpaid lines
          </label>

          <button
            onClick={() =>
              setFilters({
                q: "",
                bucket: "",
                vendor: "",
                payment: "",
                dateFrom: undefined,
                dateTo: undefined,
                estMin: "",
                estMax: "",
                actMin: "",
                actMax: "",
                hasCredit: false,
                hasUnpaid: false,
              })
            }
            className="ml-auto text-sm text-gray-600 hover:text-gray-900"
          >
            Clear filters
          </button>
        </div>
      </div>

      {/* PO list table */}
      <div className="overflow-x-auto bg-white rounded-xl border">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100 text-left">
            <tr>
              <th className="p-3">PO</th>
              <th className="p-3">Project/Dept</th>
              <th className="p-3">Bucket (Avail)</th>
              <th className="p-3">Vendors</th>
              <th className="p-3">Created</th>
              <th className="p-3 text-right">Est T.Price</th>
              <th className="p-3 text-right">Actual T.Price</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedPOs.map((po) => {
              const t = poTotals[po.id];
              const label = po.project ?? po.department ?? "—";
              return (
                <tr key={po.id} className="border-t hover:bg-gray-50 cursor-pointer" onClick={() => setOpenPO(po)}>
                  <td className="p-3 font-medium">{po.id}</td>
                  <td className="p-3">{label}</td>
                  <td className="p-3">
                    {po.budgetBucket}{" "}
                    <span className="text-xs text-gray-500"> (ETB {fmt(po.budgetAvailable)})</span>
                  </td>
                  <td className="p-3">{po.vendorSummary ?? "—"}</td>
                  <td className="p-3">{po.createdAt}</td>
                  <td className="p-3 text-right">ETB {fmt(t.est)}</td>
                  <td className="p-3 text-right">ETB {fmt(t.act)}</td>
                  <td className="p-3 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenPO(po);
                      }}
                      className="px-3 py-1.5 rounded bg-[#357482] text-cyan-800"
                    >
                      View
                    </button>
                  </td>
                </tr>
              );
            })}
            {pagedPOs.length === 0 && (
              <tr>
                <td className="p-6 text-center text-gray-500" colSpan={8}>
                  No purchase orders match the filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: PO items & finance actions */}
      {openPO && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={closeModal} />
          <div className="absolute inset-0 p-4 flex items-center justify-center">
            <div className="w-full max-w-6xl bg-white rounded-2xl shadow-xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b">
                <div>
                  <div className="text-sm text-gray-500">Purchase Order</div>
                  <div className="font-semibold">
                    {openPO.id} • {openPO.project ?? openPO.department} • Bucket: {openPO.budgetBucket} (Avail: ETB{" "}
                    {fmt(openPO.budgetAvailable)})
                  </div>
                  <div className="text-xs text-gray-500">
                    Raised by {openPO.raisedBy} • Approved by {openPO.approvedByProc} • {openPO.createdAt}
                  </div>
                </div>
                <button onClick={closeModal} className="rounded-lg px-3 py-1.5 bg-gray-100 hover:bg-gray-200">
                  Close
                </button>
              </div>

              {/* Warning */}
              {warning && (
                <div className="mx-5 mt-4 mb-0 flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-800 px-3 py-2 rounded-lg text-sm">
                  <span className="mt-0.5">⚠️</span>
                  <div className="flex-1">{warning}</div>
                  <button onClick={() => setWarning("")} className="text-amber-800/70 hover:text-amber-900 text-xs">
                    Dismiss
                  </button>
                </div>
              )}

              {/* Actions */}
              <div className="px-5 py-4 flex flex-wrap gap-2">
                <button
                  onClick={() => confirmBudgetAndApprove(openPO.id)}
                  disabled={!canFinance}
                  className={clsx(
                    "px-3 py-2 rounded-lg text-sm",
                    canFinance ? "bg-indigo-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed"
                  )}
                >
                  Confirm Budget & Approve
                </button>

                {/* Pay */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => doPay(openPO.id)}
                    disabled={!canFinance}
                    className={clsx(
                      "px-3 py-2 rounded-lg text-sm",
                      canFinance ? "bg-emerald-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed"
                    )}
                  >
                    Pay Selected
                  </button>
                  <select
                    value={payForm.type}
                    onChange={(e) => setPayForm({ ...payForm, type: e.target.value as PaymentType })}
                    className="rounded border px-2 py-1 text-sm bg-white"
                  >
                    {["Cash", "Bank Transfer", "Cheque", "Credit"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Payment Ref"
                    className="rounded border px-2 py-1 text-sm"
                    value={payForm.ref}
                    onChange={(e) => setPayForm({ ...payForm, ref: e.target.value })}
                  />
                </div>

                <button
                  onClick={() => confirmReceipts(openPO.id)}
                  disabled={!canFinance}
                  className={clsx(
                    "px-3 py-2 rounded-lg text-sm",
                    canFinance ? "bg-sky-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed"
                  )}
                >
                  Confirm Receipts
                </button>

                <button
                  onClick={() => postLedger(openPO.id)}
                  disabled={!canFinance}
                  className={clsx(
                    "px-3 py-2 rounded-lg text-sm",
                    canFinance ? "bg-teal-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed"
                  )}
                >
                  Post to Ledger
                </button>

                {/* AP */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => scheduleAP(openPO.id)}
                    disabled={!canFinance}
                    className={clsx(
                      "px-3 py-2 rounded-lg text-sm",
                      canFinance ? "bg-amber-600 text-cyan-800" : "bg-gray-300 text-gray-600 cursor-not-allowed"
                    )}
                  >
                    Schedule AP (Credit)
                  </button>
                  <input
                    type="number"
                    min={0}
                    className="rounded border px-2 py-1 text-sm w-24"
                    value={apForm.terms}
                    onChange={(e) => setApForm({ ...apForm, terms: Number(e.target.value) })}
                    title="Credit terms (days)"
                  />
                  <input
                    type="date"
                    className="rounded border px-2 py-1 text-sm"
                    value={apForm.due}
                    onChange={(e) => setApForm({ ...apForm, due: e.target.value })}
                    title="Due date (optional)"
                  />
                </div>

                {/* GRN */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => confirmGRN(openPO.id)}
                    className="px-3 py-2 rounded-lg text-sm bg-[#357482] text-cyan-800"
                  >
                    Confirm GRN
                  </button>
                  <input
                    placeholder="GRN No."
                    className="rounded border px-2 py-1 text-sm"
                    value={grnForm.no}
                    onChange={(e) => setGrnForm({ ...grnForm, no: e.target.value })}
                  />
                  <input
                    type="date"
                    className="rounded border px-2 py-1 text-sm"
                    value={grnForm.date}
                    onChange={(e) => setGrnForm({ ...grnForm, date: e.target.value })}
                  />
                </div>
              </div>

              {/* Items table */}
              <div className="p-5 pt-0 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-100 text-left">
                    <tr>
                      <th className="p-2">
                        <input
                          type="checkbox"
                          checked={
                            openPO.items.length > 0 &&
                            openPO.items.every((i) => selectedRows[i.id])
                          }
                          onChange={(e) => {
                            const all: Record<string, boolean> = {};
                            openPO.items.forEach((i) => (all[i.id] = e.target.checked));
                            setSelectedRows(all);
                          }}
                        />
                      </th>
                      <th className="p-2">Item</th>
                      <th className="p-2">Qty</th>
                      <th className="p-2">Est.</th>
                      <th className="p-2">Actual</th>
                      <th className="p-2">Vendor</th>
                      <th className="p-2">Payment</th>
                      <th className="p-2">Status</th>
                      <th className="p-2">Refs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openPO.items.map((it) => (
                      <tr key={it.id} className="border-t align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            checked={!!selectedRows[it.id]}
                            onChange={(e) =>
                              setSelectedRows((s) => ({ ...s, [it.id]: e.target.checked }))
                            }
                          />
                        </td>
                        <td className="p-2">
                          <div className="font-medium">{it.desc}</div>
                          <div className="text-xs text-gray-500">{it.sku ?? it.id}</div>
                          {it.notes && <div className="text-xs text-gray-600 mt-1 italic">{it.notes}</div>}
                        </td>
                        <td className="p-2">{it.qty}</td>
                        <td className="p-2">ETB {fmt(it.estPrice)}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            className="w-24 rounded border px-2 py-1"
                            value={it.actualPrice ?? 0}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setPOs((prev) =>
                                prev.map((po) =>
                                  po.id !== openPO.id
                                    ? po
                                    : {
                                        ...po,
                                        items: po.items.map((x) =>
                                          x.id === it.id ? { ...x, actualPrice: v } : x
                                        ),
                                      }
                                )
                              );
                            }}
                          />
                        </td>
                        <td className="p-2">{it.vendor}</td>
                        <td className="p-2">
                          {it.paymentType ?? <span className="text-gray-400">—</span>}
                          {it.creditTermsDays ? (
                            <div className="text-xs text-gray-500">{it.creditTermsDays} days</div>
                          ) : null}
                          {it.dueDate ? <div className="text-xs text-amber-700">Due: {it.dueDate}</div> : null}
                        </td>
                        <td className="p-2 space-x-1">
                          <Chip ok={has(it, "ApprovedByProc")} label="Proc" />
                          <Chip ok={has(it, "BudgetConfirmed")} label="Budget" />
                          <Chip ok={has(it, "FinanceApproved")} label="Fin" />
                          <Chip ok={has(it, "Paid")} label="Paid" />
                          <Chip ok={has(it, "ReceiptConfirmed")} label="Receipt" />
                          <Chip ok={has(it, "LedgerPosted")} label="Ledger" />
                          <Chip ok={has(it, "ScheduledAP")} label="AP" />
                          <Chip ok={has(it, "GRNConfirmed")} label="GRN" />
                        </td>
                        <td className="p-2">
                          {it.paymentRef && <div className="text-xs">PayRef: {it.paymentRef}</div>}
                          {it.receiptRef && <div className="text-xs">Rcpt: {it.receiptRef}</div>}
                          {it.grnNo && (
                            <div className="text-xs">
                              GRN: {it.grnNo} ({it.grnDate})
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-3 text-xs text-gray-500">
                  Showing <b>{openPO.items.length}</b> items
                </div>
                {/* Pager */}
                <div className="flex items-center justify-end gap-2 p-3">
                <button
                    onClick={() => setPage(1)}
                    disabled={page === 1}
                    className="px-2 py-1 rounded border disabled:opacity-50"
                >
                    « First
                </button>
                <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-2 py-1 rounded border disabled:opacity-50"
                >
                    ‹ Prev
                </button>
                <span className="text-sm text-gray-600">
                    Page <b>{page}</b> / <b>{pageCount}</b>
                </span>
                <button
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    disabled={page === pageCount}
                    className="px-2 py-1 rounded border disabled:opacity-50"
                >
                    Next ›
                </button>
                <button
                    onClick={() => setPage(pageCount)}
                    disabled={page === pageCount}
                    className="px-2 py-1 rounded border disabled:opacity-50"
                >
                    Last »
                </button>
                </div>

              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
