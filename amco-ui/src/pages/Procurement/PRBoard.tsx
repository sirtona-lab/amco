// src/pages/procurement/PRBoard.tsx
import { useMemo, useState } from "react";
import { useWorkflow } from "../../workflow/store";
import { applyPR, can, type PREvent } from "../../workflow/engine";
import { useAuth } from "../../context/AuthContext";
import StatusPill from "../../components/StatusPill";
import Modal from "../../components/Modal";

export default function PRBoard() {
  const { role } = useAuth();
  const s = useWorkflow();

  // filters
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("ALL");
  const [expand, setExpand] = useState<string | null>(null);

  // action modals state (vendor/po, budget check, QA, pay, grn, post)
  const [poOpen, setPoOpen] = useState(false);
  const [poVendor, setPoVendor] = useState("");
  const [poNo, setPoNo] = useState("");
  const [modalId, setModalId] = useState<string | null>(null);

  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetOK, setBudgetOK] = useState(true);
  const [budgetNote, setBudgetNote] = useState("");

  const [qaOpen, setQaOpen] = useState(false);
  const [qa, setQa] = useState<"PASS" | "FAIL">("PASS");
  const [qaRemarks, setQaRemarks] = useState("");

  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState<number | "">("");
  const [payMethod, setPayMethod] = useState<"Bank" | "Cheque" | "Cash">("Bank");

  const [grnOpen, setGrnOpen] = useState(false);
  const [grnNo, setGrnNo] = useState("");

  const [postOpen, setPostOpen] = useState(false);
  const [warehouse, setWarehouse] = useState("Main Warehouse");

  const prs = useMemo(() => {
    const list = Object.values(s.prs);
    return list
      .filter(p =>
        q ? [p.id, p.vendor ?? "", p.poNo ?? "", p.site ?? ""].join(" ").toLowerCase().includes(q.toLowerCase()) : true
      )
      .filter(p => (status === "ALL" ? true : p.status === status))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [s.prs, q, status]);

  const trigger = (id: string, ev: PREvent) => {
    if (!role) return;
    if (!can(role, ev)) return;
    s.update(st => applyPR(st, id, ev));
  };

  // openers
  const openPO = (id: string) => { setModalId(id); setPoOpen(true); setPoVendor(""); setPoNo(""); };
  const openBudget = (id: string) => { setModalId(id); setBudgetOpen(true); setBudgetOK(true); setBudgetNote(""); };
  const openQA = (id: string) => { setModalId(id); setQaOpen(true); setQa("PASS"); setQaRemarks(""); };
  const openPay = (id: string) => { setModalId(id); setPayOpen(true); setPayAmt(""); setPayMethod("Bank"); };
  const openGRN = (id: string) => { setModalId(id); setGrnOpen(true); setGrnNo(""); };
  const openPost = (id: string) => { setModalId(id); setPostOpen(true); setWarehouse("Main Warehouse"); };

  // submitters
  const submitPO = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "PROCURE_ESTIMATE", by: role, vendor: poVendor, poNo });
    setPoOpen(false);
  };

  const submitBudget = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "FINANCE_BUDGET_CHECK", by: role, ok: budgetOK, note: budgetNote });
    setBudgetOpen(false);
  };

  const submitQA = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "QA_RESULT", by: role, result: qa, remarks: qaRemarks || undefined });
    setQaOpen(false);
  };

  const submitPay = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "FINANCE_PAY", by: role, amount: payAmt === "" ? undefined : +payAmt, method: payMethod });
    setPayOpen(false);
  };

  const submitGRN = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "CREATE_GRN", by: role, grnNo });
    setGrnOpen(false);
  };

  const submitPost = () => {
    if (!modalId || !role) return;
    trigger(modalId, { type: "POST_INVENTORY", by: role, warehouse });
    setPostOpen(false);
  };

  return (
    <div className="mx-auto max-w-7xl">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold text-gray-800">Purchase Requests</h1>
        <div className="ml-auto flex items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by PR id / vendor / site / PO"
            className="w-80 rounded-lg border px-3 py-2 text-sm"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="ALL">All statuses</option>
            {[
              "PR_RAISED",
              "PLANT_APPROVED",
              "PROC_ESTIMATED",
              "DCEO_APPROVED",
              "CEO_APPROVED",
              "FIN_BUDGET_OK",
              "FIN_BUDGET_REVIEW",
              "FIN_FINAL_APPROVED",
              "PURCHASED",
              "QA_PASS",
              "QA_FAIL",
              "GRN_CREATED",
              "INVENTORY_POSTED",
              "PAID",
            ].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-4 py-3">PR ID</th>
              <th className="px-4 py-3">Site</th>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">PO No</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {prs.map((p) => (
              <PRRow
                key={p.id}
                row={p}
                role={role!}
                expanded={expand === p.id}
                onToggle={() => setExpand(v => (v === p.id ? null : p.id))}
                onPlantApprove={() => trigger(p.id, { type: "PLANT_APPROVE_PR", by: role! })}
                onOpenPO={() => openPO(p.id)}
                onDCEO={() => trigger(p.id, { type: "DCEO_APPROVE", by: role! })}
                onCEO={() => trigger(p.id, { type: "CEO_APPROVE", by: role! })}
                onOpenBudget={() => openBudget(p.id)}
                onFinFinal={() => trigger(p.id, { type: "FINANCE_FINAL_APPROVE", by: role! })}
                onPurchase={() => trigger(p.id, { type: "FIELD_PURCHASE", by: role! })}
                onOpenQA={() => openQA(p.id)}
                onOpenGRN={() => openGRN(p.id)}
                onOpenPost={() => openPost(p.id)}
                onOpenPay={() => openPay(p.id)}
              />
            ))}
            {!prs.length && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-gray-500">
                  No PR found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="Procurement Estimate">
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Vendor</label>
            <input
              value={poVendor}
              onChange={(e) => setPoVendor(e.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">PO No</label>
            <input
              value={poNo}
              onChange={(e) => setPoNo(e.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setPoOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
              Cancel
            </button>
            <button
              onClick={submitPO}
              className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
            >
              Save
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={budgetOpen} onClose={() => setBudgetOpen(false)} title="Finance Budget Check">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2">
              <input
                type="radio"
                className="text-cyan-600"
                checked={budgetOK}
                onChange={() => setBudgetOK(true)}
              />
              OK
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="radio"
                className="text-cyan-600"
                checked={!budgetOK}
                onChange={() => setBudgetOK(false)}
              />
              Needs review
            </label>
          </div>
          <textarea
            value={budgetNote}
            onChange={(e) => setBudgetNote(e.target.value)}
            placeholder="Notes…"
            className="w-full rounded-lg border px-3 py-2"
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setBudgetOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
              Cancel
            </button>
            <button
              onClick={submitBudget}
              className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
            >
              Submit
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={qaOpen} onClose={() => setQaOpen(false)} title="QA Result">
        <div className="space-y-3">
          <select
            value={qa}
            onChange={(e) => setQa(e.target.value as "PASS" | "FAIL")}
            className="w-full rounded-lg border px-3 py-2"
          >
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
          </select>
        </div>
        <div className="mt-3">
          <textarea
            value={qaRemarks}
            onChange={(e) => setQaRemarks(e.target.value)}
            className="w-full rounded-lg border px-3 py-2"
            rows={3}
            placeholder="Remarks (optional)"
          />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={() => setQaOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={submitQA}
            className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
          >
            Submit
          </button>
        </div>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Finance Pay">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Amount (ETB)</label>
            <input
              type="number"
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value === "" ? "" : +e.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as any)}
              className="w-full rounded-lg border px-3 py-2"
            >
              <option>Bank</option>
              <option>Cheque</option>
              <option>Cash</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={() => setPayOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={submitPay}
            className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
          >
            Pay
          </button>
        </div>
      </Modal>

      <Modal open={grnOpen} onClose={() => setGrnOpen(false)} title="Create GRN">
        <div className="space-y-3">
          <input
            value={grnNo}
            onChange={(e) => setGrnNo(e.target.value)}
            placeholder="GRN Number"
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={() => setGrnOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={submitGRN}
            className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
          >
            Create
          </button>
        </div>
      </Modal>

      <Modal open={postOpen} onClose={() => setPostOpen(false)} title="Post to Inventory">
        <div className="space-y-3">
          <input
            value={warehouse}
            onChange={(e) => setWarehouse(e.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={() => setPostOpen(false)} className="rounded-lg border px-3 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={submitPost}
            className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white"
          >
            Post
          </button>
        </div>
      </Modal>
    </div>
  );
}

/* ----------------------------- Row Component ----------------------------- */

function PRRow({
  row,
  role,
  expanded,
  onToggle,
  onPlantApprove,
  onOpenPO,
  onDCEO,
  onCEO,
  onOpenBudget,
  onFinFinal,
  onPurchase,
  onOpenQA,
  onOpenGRN,
  onOpenPost,
  onOpenPay,
}: {
  row: import("../../workflow/types").PurchaseRequest;
  role: import("../../workflow/types").Role;
  expanded: boolean;
  onToggle: () => void;
  onPlantApprove: () => void;
  onOpenPO: () => void;
  onDCEO: () => void;
  onCEO: () => void;
  onOpenBudget: () => void;
  onFinFinal: () => void;
  onPurchase: () => void;
  onOpenQA: () => void;
  onOpenGRN: () => void;
  onOpenPost: () => void;
  onOpenPay: () => void;
}) {
  const tone =
    row.status === "PAID"
      ? "success"
      : row.status?.includes("REVIEW") || row.status?.includes("FAIL")
      ? "danger"
      : row.status?.includes("APPROVED") || row.status?.includes("OK") || row.status?.includes("POSTED") || row.status?.includes("PASS")
      ? "success"
      : "info";

  return (
    <>
      <tr className="border-t">
        <td className="px-4 py-3">
          <button
            onClick={onToggle}
            className="font-mono text-xs text-cyan-700 hover:underline"
          >
            {row.id}
          </button>
        </td>
        <td className="px-4 py-3">{row.site ?? "-"}</td>
        <td className="px-4 py-3">{row.vendor ?? "-"}</td>
        <td className="px-4 py-3">{row.poNo ?? "-"}</td>
        <td className="px-4 py-3">{new Date(row.createdAt).toLocaleString()}</td>
        <td className="px-4 py-3">{row.items.length}</td>
        <td className="px-4 py-3">
          <StatusPill text={row.status.replaceAll("_", " ")} tone={tone as any} />
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {role === "PlantManager" && (
              <button onClick={onPlantApprove} className="rounded-md border px-2 py-1 text-sm">
                Plant Approve
              </button>
            )}
            {role === "ProcurementOfficer" && (
              <button onClick={onOpenPO} className="rounded-md border px-2 py-1 text-sm">
                Estimate (Vendor/PO)
              </button>
            )}
            {role === "DeputyCEO" && (
              <button onClick={onDCEO} className="rounded-md border px-2 py-1 text-sm">
                DCEO Approve
              </button>
            )}
            {role === "CEO" && (
              <button onClick={onCEO} className="rounded-md border px-2 py-1 text-sm">
                CEO Approve
              </button>
            )}
            {(role === "FinanceBudget" || role === "FinancePayment") && (
              <button onClick={onOpenBudget} className="rounded-md border px-2 py-1 text-sm">
                Budget Check
              </button>
            )}
            {role === "FinancePayment" && (
              <button onClick={onFinFinal} className="rounded-md border px-2 py-1 text-sm">
                Final Approve
              </button>
            )}
            {role === "FieldProcurement" && (
              <button onClick={onPurchase} className="rounded-md border px-2 py-1 text-sm">
                Purchase
              </button>
            )}
            {role === "QualityAssurance" && (
              <button onClick={onOpenQA} className="rounded-md border px-2 py-1 text-sm">
                QA Result
              </button>
            )}
            {role === "InventoryManager" && (
              <>
                <button onClick={onOpenGRN} className="rounded-md border px-2 py-1 text-sm">
                  Create GRN
                </button>
                <button onClick={onOpenPost} className="rounded-md border px-2 py-1 text-sm">
                  Post to Inventory
                </button>
              </>
            )}
            {(role === "FinanceBudget" || role === "FinancePayment") && (
              <button onClick={onOpenPay} className="rounded-md border px-2 py-1 text-sm">
                Pay
              </button>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="border-t bg-gray-50/50">
          <td colSpan={8} className="px-4 py-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="font-medium text-gray-700 mb-2">Items</div>
                <ul className="space-y-1 text-sm text-gray-700">
                  {row.items.map((it, i) => (
                    <li key={i} className="flex items-center justify-between">
                      <span>{it.name}</span>
                      <span className="text-gray-500">
                        {it.qty} {it.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-medium text-gray-700 mb-2">History</div>
                <ul className="space-y-1 text-xs text-gray-600">
                  {row.history
                    .slice()
                    .reverse()
                    .map((h, i) => (
                      <li key={i}>
                        <span className="font-mono text-[11px] text-gray-500">
                          {new Date(h.at).toLocaleString()}
                        </span>{" "}
                        — <span className="font-medium">{h.by}</span>: {h.action}
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
