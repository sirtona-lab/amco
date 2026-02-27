import { useMemo, useState } from "react";
import Modal from "../components/Modal";
import { fmt, today, uid } from "../pages/Procurement/lib/Types";

type SiteChannel = "Site" | "Reorder";
type Dept = "Operation" | "Office";

export type SiteReorderRow = {
  id: string;
  channel: SiteChannel;
  reqNo: string;
  requester: string;
  dept: Dept;
  vendor?: string;
  budget: number;
  status:
    | "Draft" | "PlantApproved" | "ToStore" | "POCreated" | "DCEOApproved"
    | "FinanceDraft" | "Escalated" | "FinanceApproved" | "Rejected"
    | "Purchased" | "DeliveredStore" | "DeliveredSite";
  items: { sku: string; name: string; qty: number; unit: string; estPrice: number; actPrice?: number }[];
  receipts: string[];
  grn?: string; siv?: string; reasonReject?: string;
};

export type OfficeRow = {
  id: string;
  reqNo: string;
  requester: string;
  itemDesc: string;
  qty: number;
  unit: string;
  budget: number;
  status: "Draft"|"POCreated"|"DCEOServiceApproved"|"FinanceDraft"|"FinanceApproved"|"Rejected"|"Purchased"|"DeliveredSite";
  receipts: string[];
  reasonReject?: string;
};

type Props<T> = {
  open: boolean;
  onClose: () => void;
  /** When true, form submits a Site/Reorder purchase request; otherwise, Office flow */
  siteOrReorder?: boolean;
  /** Called with a fully constructed row for insertion */
  onCreate: (row: T) => void;
};

export default function PurchaseRequestForm<T extends SiteReorderRow | OfficeRow>({
  open, onClose, siteOrReorder = false, onCreate
}: Props<T>) {
  const [step, setStep] = useState<1 | 2>(1);

  // shared
  const [reqNo, setReqNo] = useState(genReqNo(siteOrReorder));
  const [requester, setRequester] = useState("");
  const [dept, setDept] = useState<Dept>(siteOrReorder ? "Operation" : "Office");
  const [channel, setChannel] = useState<SiteChannel>("Site"); // only used for site/reorder
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");

  // items (used for Site/Reorder flow)
  const [items, setItems] = useState<{ sku: string; name: string; qty: number; unit: string; estPrice: number }[]>([
    { sku: "", name: "", qty: 1, unit: "pcs", estPrice: 0 },
  ]);

  // single-line office flow fields
  const [itemDesc, setItemDesc] = useState("");
  const [qty, setQty] = useState<number>(1);
  const [unit, setUnit] = useState("pcs");

  const estTotal = useMemo(
    () => siteOrReorder ? items.reduce((s, i) => s + (i.qty * i.estPrice), 0) : qty * 0, // 0 because office uses budget input
    [items, siteOrReorder, qty]
  );

  const canContinue = useMemo(() => {
    if (!requester || !reqNo) return false;
    if (siteOrReorder) {
      if (!items.length) return false;
      return items.every(i => i.sku && i.name && i.qty > 0 && i.unit && i.estPrice >= 0);
    }
    // office
    return !!itemDesc && qty > 0 && !!unit;
  }, [requester, reqNo, siteOrReorder, items, itemDesc, qty, unit]);

  const [budget, setBudget] = useState<number>(0);

  const handleAddItem = () => setItems(prev => [...prev, { sku: "", name: "", qty: 1, unit: "pcs", estPrice: 0 }]);
  const handleRemoveItem = (idx: number) => setItems(prev => prev.filter((_, i) => i !== idx));
 
  

  const save = () => {
    if (!canContinue) return;

    if (siteOrReorder) {
      const row: SiteReorderRow = {
        id: uid(),
        channel,
        reqNo,
        requester,
        dept,
        vendor: vendor || undefined,
        budget,
        status: "Draft", // initial
        items: items.map(i => ({ ...i })),
        receipts: [],
        // optional fields remain undefined initially
      };
      onCreate(row as T);
      onClose();
      reset();
      return;
    }

    const row: OfficeRow = {
      id: uid(),
      reqNo,
      requester,
      itemDesc,
      qty,
      unit,
      budget,
      status: "Draft",
      receipts: []
    };
    onCreate(row as T);
    onClose();
    reset();
  };

  const reset = () => {
    setStep(1);
    setReqNo(genReqNo(siteOrReorder));
    setRequester("");
    setDept(siteOrReorder ? "Operation" : "Office");
    setChannel("Site");
    setVendor("");
    setNotes("");
    setItems([{ sku: "", name: "", qty: 1, unit: "pcs", estPrice: 0 }]);
    setItemDesc("");
    setQty(1);
    setUnit("pcs");
    setBudget(0);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={siteOrReorder ? "New Purchase Request (Site / Reorder)" : "New Office Purchase Request"}
      footer={
        <>
          <button onClick={onClose} className="rounded-lg bg-gray-200 px-4 py-2 text-sm">Cancel</button>
          {step === 1 ? (
            <button disabled={!canContinue} onClick={() => setStep(2)}
              className={`rounded-lg px-4 py-2 text-sm text-cyan-800 ${canContinue ? "bg-[#357482]" : "bg-gray-300 cursor-not-allowed"}`}>
              Continue
            </button>
          ) : (
            <button onClick={save} className="rounded-lg bg-[#357482] px-4 py-2 text-sm text-cyan-800">Create</button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Header fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Request No." required>
            <input value={reqNo} onChange={e => setReqNo(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
          </Field>
          <Field label="Requester" required>
            <input value={requester} onChange={e => setRequester(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
          </Field>

          <Field label="Department" required>
            <select value={dept} onChange={e => setDept(e.target.value as Dept)} className="w-full rounded-lg border px-3 py-2 bg-white">
              <option>Operation</option>
              <option>Office</option>
            </select>
          </Field>

          {siteOrReorder ? (
            <Field label="Channel" required>
              <select value={channel} onChange={e => setChannel(e.target.value as SiteChannel)} className="w-full rounded-lg border px-3 py-2 bg-white">
                <option>Site</option>
                <option>Reorder</option>
              </select>
            </Field>
          ) : (
            <Field label="Unit" required>
              <input value={unit} onChange={e => setUnit(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
            </Field>
          )}

          {/* Vendor (optional) */}
          <Field label="Vendor (optional)">
            <input value={vendor} onChange={e => setVendor(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
          </Field>

          {/* Budget */}
          <Field label="Budget (ETB)" required>
            <input type="number" min={0} value={budget} onChange={e => setBudget(Number(e.target.value))} className="w-full rounded-lg border px-3 py-2 text-right" />
          </Field>
        </div>

        {/* Body by flow */}
        {siteOrReorder ? (
          <>
            <div className="rounded-2xl border bg-white overflow-hidden">
              <div className="flex items-center p-3 border-b">
                <div className="font-medium">Items</div>
                <button onClick={handleAddItem} className="ml-auto rounded bg-gray-200 px-3 py-2 text-xs">Add Item</button>
              </div>
              <div className="max-h-[40vh] overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-100 sticky top-0">
                    <tr>
                      <th className="p-3 text-left">SKU</th>
                      <th className="p-3 text-left">Name</th>
                      <th className="p-3 text-right">Qty</th>
                      <th className="p-3">Unit</th>
                      <th className="p-3 text-right">Est. Price</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="p-2"><input value={it.sku} onChange={e => updateItem(idx, { sku: e.target.value }, items, setItems)} className="w-full rounded border px-2 py-1" /></td>
                        <td className="p-2"><input value={it.name} onChange={e => updateItem(idx, { name: e.target.value }, items, setItems)} className="w-full rounded border px-2 py-1" /></td>
                        <td className="p-2 text-right"><input type="number" min={1} value={it.qty} onChange={e => updateItem(idx, { qty: Number(e.target.value) }, items, setItems)} className="w-24 rounded border px-2 py-1 text-right" /></td>
                        <td className="p-2"><input value={it.unit} onChange={e => updateItem(idx, { unit: e.target.value }, items, setItems)} className="w-24 rounded border px-2 py-1" /></td>
                        <td className="p-2 text-right"><input type="number" min={0} value={it.estPrice} onChange={e => updateItem(idx, { estPrice: Number(e.target.value) }, items, setItems)} className="w-28 rounded border px-2 py-1 text-right" /></td>
                        <td className="p-2"><button onClick={() => handleRemoveItem(idx)} className="rounded bg-rose-600 px-2 py-1 text-xs text-cyan-800">Remove</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-6 p-3 border-t text-sm">
                <div className="text-gray-600">Est T.Price:</div>
                <div className="text-right font-semibold">ETB {fmt(estTotal)}</div>
              </div>
            </div>

            <Field label="Notes">
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className="w-full rounded-lg border px-3 py-2" />
            </Field>
          </>
        ) : (
          <>
            <div className="rounded-2xl border bg-white p-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Field label="Item Description" required>
                  <input value={itemDesc} onChange={e => setItemDesc(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
                </Field>
                <Field label="Quantity" required>
                  <input type="number" min={1} value={qty} onChange={e => setQty(Number(e.target.value))} className="w-full rounded-lg border px-3 py-2 text-right" />
                </Field>
                <Field label="Unit" required>
                  <input value={unit} onChange={e => setUnit(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
                </Field>
              </div>
            </div>

            <Field label="Notes">
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className="w-full rounded-lg border px-3 py-2" />
            </Field>
          </>
        )}

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 text-xs text-gray-500">
          <Dot active={step===1}/> <span>Details</span>
          <span className="mx-2">·</span>
          <Dot active={step===2}/> <span>Review & Create</span>
        </div>

        {/* Review box on step 2 */}
        {step === 2 && (
          <div className="rounded-2xl border bg-white p-4">
            <div className="font-medium mb-2">Review</div>
            <ul className="text-sm text-gray-700 space-y-1">
              <li><b>Request No:</b> {reqNo}</li>
              <li><b>Requester:</b> {requester}</li>
              <li><b>Department:</b> {dept}</li>
              {siteOrReorder && <li><b>Channel:</b> {channel}</li>}
              {!!vendor && <li><b>Vendor:</b> {vendor}</li>}
              <li><b>Budget:</b> ETB {fmt(budget)}</li>
              {!!notes && <li><b>Notes:</b> {notes}</li>}
              {siteOrReorder ? (
                <li><b>Items:</b> {items.length} — est total ETB {fmt(estTotal)}</li>
              ) : (
                <li><b>Item:</b> {itemDesc} — {qty} {unit}</li>
              )}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: any }) {
  return (
    <label className="block">
      <div className="mb-1 text-sm font-medium text-gray-700">
        {label}{required && <span className="text-rose-600"> *</span>}
      </div>
      {children}
    </label>
  );
}

function Dot({ active }: { active: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${active ? "bg-[#357482]" : "bg-gray-300"}`} />;
}

function updateItem<T extends object>(idx: number, patch: Partial<T>, list: T[], setList: (v: T[]) => void) {
  const copy = list.slice(); copy[idx] = { ...copy[idx], ...patch }; setList(copy);
}

function genReqNo(site: boolean) {
  const prefix = site ? "PR" : "OP";
  const d = today().replaceAll("-", "");
  const r = Math.floor(Math.random()*900 + 100);
  return `${prefix}-${d}-${r}`;
}
