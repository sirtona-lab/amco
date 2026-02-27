import { useMemo, useState } from "react";

type Line = {
  itemType: string;
  unit: string;
  quantity: string; // keep as string for inputs
  estimatedUnitPrice: string;
  actualUnitPrice: string;
  note: string;
};

const currency = (n: number) => (isFinite(n) && n > 0 ? n.toFixed(2) : "");

export default function PurchaseRequisitionCreate() {
  const [prDate, setPrDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [refNo, setRefNo] = useState("");
  const [poNo, setPoNo] = useState("");
  const [purpose, setPurpose] = useState("");
  const [, setAttachments] = useState<FileList | null>(null);
  const [lines, setLines] = useState<Line[]>([
    { itemType: "", unit: "pcs", quantity: "1", estimatedUnitPrice: "", actualUnitPrice: "", note: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const addLine = () =>
    setLines((x) => [...x, { itemType: "", unit: "pcs", quantity: "1", estimatedUnitPrice: "", actualUnitPrice: "", note: "" }]);

  const removeLine = (i: number) =>
    setLines((x) => x.filter((_, idx) => idx !== i));

  const updateLine = (i: number, key: keyof Line, val: string) =>
    setLines((x) => x.map((row, idx) => (idx === i ? { ...row, [key]: val } : row)));

  const estSubtotal = useMemo(
    () =>
      lines.reduce(
        (s, l) => s + Number(l.quantity || 0) * Number(l.estimatedUnitPrice || 0),
        0
      ),
    [lines]
  );

  const actSubtotal = useMemo(
    () =>
      lines.reduce(
        (s, l) => s + Number(l.quantity || 0) * Number(l.actualUnitPrice || 0),
        0
      ),
    [lines]
  );

  // simple validation to mirror your MR screen
  const errors: string[] = [];
  if (!prDate) errors.push("Date is required.");
  if (!refNo.trim()) errors.push("Ref No is required.");
  if (!purpose.trim()) errors.push("Purpose is required.");
  lines.forEach((l, i) => {
    if (!l.itemType.trim()) errors.push(`Item ${i + 1}: item type is required.`);
    if (!l.unit.trim()) errors.push(`Item ${i + 1}: unit is required.`);
    if (!(Number(l.quantity) > 0)) errors.push(`Item ${i + 1}: quantity must be > 0.`);
  });
  const canSubmit = errors.length === 0 && lines.length > 0 && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const payload = {
        refNo: refNo.trim(),
        prDate,
        poNo: poNo.trim() || null,
        purpose: purpose.trim(),
        lines: lines.map((l) => ({
          itemType: l.itemType.trim(),
          unit: l.unit.trim(),
          quantity: Number(l.quantity),
          estimatedUnitPrice: l.estimatedUnitPrice === "" ? null : Number(l.estimatedUnitPrice),
          actualUnitPrice: l.actualUnitPrice === "" ? null : Number(l.actualUnitPrice),
        })),
      };

      const res = await fetch("/api/prs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      alert("Purchase Requisition submitted");
      history.back(); // or navigate
    } catch (e: any) {
      alert(e.message || "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-4xl font-extrabold tracking-tight">Purchase Requisition</h1>
        <button onClick={() => history.back()} className="rounded-xl border px-4 py-2 text-sm hover:bg-gray-50">
          Back
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
        {/* LEFT: Request Details */}
        <div className="md:col-span-2">
          <div className="rounded-2xl bg-white p-4 shadow">
            <h2 className="mb-3 text-lg font-semibold">Request Details</h2>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium">Date</label>
                <input type="date" className="w-full rounded-lg border px-3 py-2"
                  value={prDate} onChange={(e) => setPrDate(e.target.value)} />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">Ref No</label>
                <input className="w-full rounded-lg border px-3 py-2" placeholder="PR-2025-0001"
                  value={refNo} onChange={(e) => setRefNo(e.target.value)} />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">PO No (optional)</label>
                <input className="w-full rounded-lg border px-3 py-2" placeholder="PO-2025-..."
                  value={poNo} onChange={(e) => setPoNo(e.target.value)} />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">Purpose / Justification</label>
                <textarea rows={4} className="w-full resize-none rounded-lg border px-3 py-2"
                  placeholder="Describe why this purchase is needed…"
                  value={purpose} onChange={(e) => setPurpose(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Attachments (optional – matches your style) */}
          <div className="mt-6 rounded-2xl bg-white p-4 shadow">
            <h3 className="mb-2 text-base font-semibold">Attachments</h3>
            <div className="flex items-center gap-3">
              <label className="rounded-xl bg-teal-700 px-4 py-2 text-sm text-white hover:opacity-95">
                <input type="file" multiple className="hidden"
                  onChange={(e) => setAttachments(e.target.files)} />
                Choose Files
              </label>
              <p className="text-sm text-gray-500">You can upload images or PDFs (quotes, sketches, etc.).</p>
            </div>
          </div>

          {/* Error panel */}
          {errors.length > 0 && (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="mb-2 font-semibold text-red-700">Please fix:</p>
              <ul className="list-disc pl-5 text-sm text-red-700">
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* RIGHT: Items */}
        <div className="md:col-span-3">
          <div className="rounded-2xl bg-white p-4 shadow">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Items</h2>
              <button type="button" onClick={addLine} className="rounded-xl border px-3 py-2 text-sm hover:bg-gray-50">
                + Add Item
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <th className="p-2 text-left">Item Type</th>
                    <th className="p-2 text-left">Unit</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Est. U.Price</th>
                    <th className="p-2 text-right">Est T.Price</th>
                    <th className="p-2 text-right">Actual U.Price</th>
                    <th className="p-2 text-right">Actual T.Price</th>
                    <th className="p-2 text-left">Note</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, idx) => {
                    const qty = Number(l.quantity || 0);
                    const estU = Number(l.estimatedUnitPrice || 0);
                    const actU = Number(l.actualUnitPrice || 0);
                    const estT = qty * estU;
                    const actT = qty * actU;

                    return (
                      <tr key={idx} className="border-b">
                        <td className="p-2">
                          <input className="w-48 rounded-lg border px-2 py-1" placeholder="Material / Service"
                            value={l.itemType} onChange={(e) => updateLine(idx, "itemType", e.target.value)} />
                        </td>
                        <td className="p-2">
                          <input className="w-24 rounded-lg border px-2 py-1" placeholder="pcs"
                            value={l.unit} onChange={(e) => updateLine(idx, "unit", e.target.value)} />
                        </td>
                        <td className="p-2 text-right">
                          <input type="number" step="0.001" min={0.0001}
                            className="w-24 rounded-lg border px-2 py-1 text-right"
                            value={l.quantity} onChange={(e) => updateLine(idx, "quantity", e.target.value)} />
                        </td>
                        <td className="p-2 text-right">
                          <input type="number" step="0.01" min={0}
                            className="w-28 rounded-lg border px-2 py-1 text-right"
                            value={l.estimatedUnitPrice} onChange={(e) => updateLine(idx, "estimatedUnitPrice", e.target.value)} />
                        </td>
                        <td className="p-2 text-right">
                          <input readOnly value={currency(estT)}
                            className="w-28 rounded-lg border bg-gray-50 px-2 py-1 text-right" />
                        </td>
                        <td className="p-2 text-right">
                          <input type="number" step="0.01" min={0}
                            className="w-28 rounded-lg border px-2 py-1 text-right"
                            value={l.actualUnitPrice} onChange={(e) => updateLine(idx, "actualUnitPrice", e.target.value)} />
                        </td>
                        <td className="p-2 text-right">
                          <input readOnly value={currency(actT)}
                            className="w-28 rounded-lg border bg-gray-50 px-2 py-1 text-right" />
                        </td>
                        <td className="p-2">
                          <input className="w-56 rounded-lg border px-2 py-1" placeholder="Any additional note"
                            value={l.note} onChange={(e) => updateLine(idx, "note", e.target.value)} />
                        </td>
                        <td className="p-2 text-right">
                          <button type="button" onClick={() => removeLine(idx)} className="text-red-600 hover:underline">
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="p-2 font-medium" colSpan={4}>Estimated Subtotal</td>
                    <td className="p-2 text-right font-semibold">{currency(estSubtotal)}</td>
                    <td className="p-2 text-right font-medium">Actual Subtotal</td>
                    <td className="p-2 text-right font-semibold">{currency(actSubtotal)}</td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Actions bar */}
          <div className="pointer-events-none sticky bottom-4 mt-6 rounded-2xl bg-white p-4 shadow">
            <button
              onClick={submit}
              disabled={!canSubmit}
              className={`pointer-events-auto rounded-2xl px-5 py-2 text-white ${
                !canSubmit ? "bg-gray-300" : "bg-black hover:opacity-90"
              }`}
            >
              {submitting ? "Submitting…" : "Submit Purchase Requisition"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
