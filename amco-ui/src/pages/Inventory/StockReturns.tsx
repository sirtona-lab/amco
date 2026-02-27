import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  listReturnNotes,
  createReturnNote,
  type ReturnNote,
  type ReturnLogisticsLabel,
  type ReturnNoteStatus,
  type ReturnNoteReason,
} from "../../lib/returnNotes";

const LABEL_DISPLAY: Record<ReturnLogisticsLabel, string> = {
  REUSABLE: "Reusable",
  DAMAGED: "Damaged",
  DISPOSED: "Disposed",
};

const STATUS_DISPLAY: Record<ReturnNoteStatus, string> = {
  PENDING_STORE_RECEIPT: "Awaiting Store",
  PENDING_LOGISTICS_REVIEW: "Awaiting Logistics",
  COMPLETED: "Completed",
};

const REASON_OPTIONS: Array<{ value: ReturnNoteReason; label: string }> = [
  { value: "REUSE", label: "Reuse" },
  { value: "DAMAGE", label: "Damage" },
  { value: "SCRAP", label: "Scrap" },
  { value: "DEMOLISH", label: "Demolish" },
  { value: "MISSING", label: "Missing" },
  { value: "FIXED_ASSET", label: "Fixed Asset" },
];

export default function StockReturned() {
  const [notes, setNotes] = useState<ReturnNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [labelFilter, setLabelFilter] = useState<string>("");
  const { user } = useAuth();
  const canCreate = ["InventoryManager", "StoreKeeper", "Operations"].includes(user?.role ?? "");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    itemDescription: "",
    returnedQuantity: "",
    reason: "REUSE" as ReturnNoteReason,
    requestorId: user?.email ?? "",
    purchaseOrderRef: "",
    purchaseRequisitionId: "",
    notes: "",
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listReturnNotes(labelFilter ? { logisticsLabel: labelFilter } : undefined);
      setNotes(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load return notes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelFilter]);

  const filtered = useMemo(() => {
    if (!search.trim()) return notes;
    const needle = search.trim().toLowerCase();
    return notes.filter((note) => {
      const haystack = [
        note.refNo,
        note.itemDescription,
        note.requestorId,
        note.purchaseRequisition?.refNo,
        note.purchaseRequisition?.purpose,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [notes, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search return..."
          className="w-64 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
        <select
          value={labelFilter}
          onChange={(event) => setLabelFilter(event.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
        >
          <option value="">Label: Any</option>
          {Object.entries(LABEL_DISPLAY).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={load}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Refresh
        </button>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700"
          >
            {showForm ? "Hide" : "New Return Note"}
          </button>
        )}
      </div>

      {canCreate && showForm && (
        <form
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm grid gap-3 md:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.itemDescription.trim()) {
              setError("Item description is required");
              return;
            }
            const qty = Number(form.returnedQuantity);
            if (!Number.isFinite(qty) || qty <= 0) {
              setError("Returned quantity must be greater than zero");
              return;
            }
            setSaving(true);
            setError(null);
            try {
              await createReturnNote({
                itemDescription: form.itemDescription.trim(),
                returnedQuantity: qty,
                reason: form.reason,
                requestorId: (form.requestorId || user?.email || "unknown").trim(),
                purchaseOrderRef: form.purchaseOrderRef?.trim() || undefined,
                purchaseRequisitionId: form.purchaseRequisitionId?.trim() || undefined,
                notes: form.notes?.trim() || undefined,
              });
              setForm({
                itemDescription: "",
                returnedQuantity: "",
                reason: "REUSE",
                requestorId: user?.email ?? "",
                purchaseOrderRef: "",
                purchaseRequisitionId: "",
                notes: "",
              });
              setShowForm(false);
              await load();
            } catch (err: any) {
              setError(err?.message ?? "Failed to create return note");
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Item Description</label>
            <input
              value={form.itemDescription}
              onChange={(e) => setForm((f) => ({ ...f, itemDescription: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Returned Quantity</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.returnedQuantity}
              onChange={(e) => setForm((f) => ({ ...f, returnedQuantity: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Reason</label>
            <select
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value as ReturnNoteReason }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {REASON_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Requestor ID / Email</label>
            <input
              value={form.requestorId}
              onChange={(e) => setForm((f) => ({ ...f, requestorId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Purchase Requisition ID (optional)</label>
            <input
              value={form.purchaseRequisitionId}
              onChange={(e) => setForm((f) => ({ ...f, purchaseRequisitionId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500">Purchase Order Ref (optional)</label>
            <input
              value={form.purchaseOrderRef}
              onChange={(e) => setForm((f) => ({ ...f, purchaseOrderRef: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <label className="text-xs font-semibold text-slate-500">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              rows={2}
            />
          </div>
          <div className="md:col-span-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Return Note"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {error && (
          <div className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        )}
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">Loading return notes…</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">No return notes found.</div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Return No</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Returned Qty</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((note) => (
                  <tr key={note.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div>{note.refNo}</div>
                      {note.purchaseRequisition?.refNo && (
                        <div className="text-xs text-slate-500">PR: {note.purchaseRequisition.refNo}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{note.itemDescription}</div>
                      <div className="text-xs text-slate-500">Requested by {note.requestorId}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatReason(note.reason)}</td>
                    <td className="px-4 py-3">{Number(note.returnedQuantity).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      {note.logisticsLabel ? (
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                          {LABEL_DISPLAY[note.logisticsLabel]}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Not labeled</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={statusTone(note.status)}>{STATUS_DISPLAY[note.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function formatReason(reason: ReturnNoteReason) {
  switch (reason) {
    case "FIXED_ASSET":
      return "Fixed Asset";
    case "DEMOLISH":
      return "Demolish";
    default:
      return reason.charAt(0) + reason.slice(1).toLowerCase();
  }
}

function statusTone(status: ReturnNoteStatus) {
  switch (status) {
    case "COMPLETED":
      return "rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700";
    case "PENDING_LOGISTICS_REVIEW":
      return "rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700";
    default:
      return "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600";
  }
}
