import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import StatusPill from "../../components/StatusPill";
import type { MaterialRequestForm, MaterialRequestStatus, MaterialRequestSide } from "../../lib/mrfSiv";
import { listMrfs, createMrf, submitMrf, approveMrf, stockCheckMrf, createSiv, finalizeSiv } from "../../lib/mrfSiv";

type ItemDraft = { key: string; name: string; unit: string; qty: number; remarks?: string };

const TIMELINE: { key: MaterialRequestStatus | "SUBMITTED"; label: string }[] = [
  { key: "SUBMITTED", label: "Submitted" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "SENT_TO_STORE", label: "Sent to Store" },
  { key: "IN_STOCK_CHECK", label: "Stock Checked" },
  { key: "SIV_CREATED", label: "SIV Created" },
  { key: "ISSUED", label: "Issued" },
  { key: "CLOSED", label: "Closed" },
];

const STATUS_TONE: Record<MaterialRequestStatus, "info" | "warn" | "success" | "danger"> = {
  DRAFT: "info",
  SUBMITTED: "info",
  PENDING_APPROVAL: "warn",
  APPROVED: "info",
  REJECTED: "danger",
  SENT_TO_STORE: "info",
  IN_STOCK_CHECK: "warn",
  PARTIALLY_FULFILLABLE: "warn",
  SIV_CREATED: "info",
  ISSUED: "success",
  CLOSED: "success",
};

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).slice(2, 10);
}

function statusReached(mrf: MaterialRequestForm, key: MaterialRequestStatus | "SUBMITTED") {
  if (key === "SUBMITTED") {
    return ["SUBMITTED", "PENDING_APPROVAL", "APPROVED", "SENT_TO_STORE", "IN_STOCK_CHECK", "PARTIALLY_FULFILLABLE", "SIV_CREATED", "ISSUED", "CLOSED"].includes(
      mrf.status,
    );
  }
  if (mrf.status === key) return true;
  return mrf.statusLogs.some((log) => log.toStatus === key);
}

function sideLabel(side: MaterialRequestSide) {
  return side === "OPERATION" ? "Operation Side (Plant Manager)" : "Office Side (Deputy CEO Service)";
}

export default function MrfSivPage() {
  const { user, role } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mrfs, setMrfs] = useState<MaterialRequestForm[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState<{
    open: boolean;
    requestorName: string;
    requestorDepartment: string;
    requestSide: MaterialRequestSide;
    neededByDate: string;
    items: ItemDraft[];
  }>({
    open: false,
    requestorName: user?.name || user?.email || "",
    requestorDepartment: user?.site || "Operations",
    requestSide: "OPERATION",
    neededByDate: "",
    items: [{ key: randomId(), name: "", unit: "pcs", qty: 1, remarks: "" }],
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});
  const [stockNote, setStockNote] = useState<Record<string, string>>({});
  const [sivDrafts, setSivDrafts] = useState<
    Record<string, { items: Record<string, number>; notifyFinance: boolean; notifyDepartment: boolean; note?: string }>
  >({});

  const canCreate = useMemo(() => role === "Operations" || role === "PlantManager", [role]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const data = await listMrfs();
      setMrfs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load MRFs");
    } finally {
      setLoading(false);
    }
  }

  const handleCreate = async (submit: boolean) => {
    if (!canCreate) return;
    setCreateError(null);
    setCreating(true);
    try {
      const payload = {
        requestorName: form.requestorName.trim(),
        requestorDepartment: form.requestorDepartment.trim(),
        requestSide: form.requestSide,
        neededByDate: form.neededByDate || undefined,
        submit,
        items: form.items.map((it) => ({
          itemName: it.name.trim(),
          unit: it.unit.trim(),
          requestedQty: it.qty,
          remarks: it.remarks?.trim() || undefined,
        })),
      };
      await createMrf(payload);
      setForm((prev) => ({
        ...prev,
        open: false,
        items: [{ key: randomId(), name: "", unit: "pcs", qty: 1, remarks: "" }],
      }));
      refresh();
    } catch (err: any) {
      setCreateError(err?.message ?? "Failed to create MRF");
    } finally {
      setCreating(false);
    }
  };

  const submit = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await submitMrf(id);
      refresh();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to submit");
    } finally {
      setBusyId(null);
    }
  };

  const approve = async (id: string, decision: "APPROVE" | "REJECT") => {
    setBusyId(id);
    setActionError(null);
    try {
      await approveMrf(id, { decision, comment: approvalNotes[id] });
      refresh();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to process approval");
    } finally {
      setBusyId(null);
    }
  };

  const stockCheck = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await stockCheckMrf(id, { note: stockNote[id] });
      refresh();
    } catch (err: any) {
      setActionError(err?.message ?? "Stock check failed");
    } finally {
      setBusyId(null);
    }
  };

  const buildDraft = (mrf: MaterialRequestForm) => {
    const base: Record<string, number> = {};
    mrf.items.forEach((it) => {
      const avail = it.availableQty ? Number(it.availableQty) : null;
      const requested = Number(it.requestedQty);
      base[it.id] = Math.max(0.0001, Math.min(avail !== null ? avail : requested, requested));
    });
    return { items: base, notifyFinance: true, notifyDepartment: true, note: "" };
  };

  const createSivDraft = async (mrf: MaterialRequestForm) => {
    const draft = sivDrafts[mrf.id] ?? buildDraft(mrf);
    setSivDrafts((prev) => (prev[mrf.id] ? prev : { ...prev, [mrf.id]: draft }));
    setBusyId(mrf.id);
    setActionError(null);
    try {
      const items = Object.entries(draft.items).map(([mrfItemId, qty]) => ({
        mrfItemId,
        issuedQty: qty,
      }));
      await createSiv(mrf.id, {
        issuedToName: mrf.requestorName,
        items,
        note: draft.note,
      });
      refresh();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to create SIV");
    } finally {
      setBusyId(null);
    }
  };

  const finalize = async (mrf: MaterialRequestForm) => {
    const latestSiv = mrf.sivs[0];
    if (!latestSiv) return;
    const draft = sivDrafts[mrf.id] ?? { notifyFinance: true, notifyDepartment: true, note: "" };
    setBusyId(mrf.id);
    setActionError(null);
    try {
      await finalizeSiv(mrf.id, latestSiv.id, {
        note: draft.note,
        notifyFinance: draft.notifyFinance,
        notifyDepartment: draft.notifyDepartment,
      });
      refresh();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to finalize SIV");
    } finally {
      setBusyId(null);
    }
  };

  const renderTimeline = (mrf: MaterialRequestForm) => (
    <div className="flex flex-wrap gap-2 text-xs mt-2">
      {TIMELINE.map((step) => {
        const reached = statusReached(mrf, step.key);
        const next = !reached && ["PENDING_APPROVAL", "APPROVED", "SENT_TO_STORE", "IN_STOCK_CHECK", "SIV_CREATED", "ISSUED"].includes(
          step.key,
        );
        return (
          <div
            key={step.key}
            className={`px-3 py-1 rounded-full border ${
              reached
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : next
                  ? "bg-amber-50 border-amber-200 text-amber-700"
                  : "bg-slate-100 border-slate-200 text-slate-500"
            }`}
          >
            {step.label}
          </div>
        );
      })}
    </div>
  );

  const canApprove = (mrf: MaterialRequestForm) => {
    if (mrf.status !== "PENDING_APPROVAL") return false;
    if (mrf.requestSide === "OPERATION") return role === "PlantManager";
    return role === "DeputyCEO";
  };

  const canStockCheck = (mrf: MaterialRequestForm) =>
    ["SENT_TO_STORE", "IN_STOCK_CHECK", "PARTIALLY_FULFILLABLE"].includes(mrf.status) &&
    (role === "StoreKeeper" || role === "InventoryManager");

  const canCreateSiv = (mrf: MaterialRequestForm) =>
    ["SENT_TO_STORE", "IN_STOCK_CHECK", "PARTIALLY_FULFILLABLE"].includes(mrf.status) &&
    (role === "StoreKeeper" || role === "InventoryManager");

  const canFinalizeSiv = (mrf: MaterialRequestForm) =>
    mrf.status === "SIV_CREATED" &&
    (role === "StoreKeeper" || role === "InventoryManager") &&
    mrf.sivs[0] &&
    mrf.sivs[0].status === "DRAFT";

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Material Request → SIV</h1>
          <p className="text-sm text-slate-600">
            Site Engineer raises an MRF, approvals follow the side (Operation vs Office), Storekeeper checks stock, issues SIV, and distributes copies.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setForm((prev) => ({ ...prev, open: true }))}
            className="inline-flex items-center rounded-md bg-blue-600 px-4 py-2 text-white shadow-sm hover:bg-blue-700"
          >
            New MRF
          </button>
        )}
      </div>

      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {actionError && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>}

      {loading ? (
        <div className="text-sm text-slate-600">Loading...</div>
      ) : (
        <div className="space-y-3">
          {mrfs.map((mrf) => {
            const latestSiv = mrf.sivs[0];
            const draft = sivDrafts[mrf.id] ?? buildDraft(mrf);
            return (
              <div key={mrf.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-800">{mrf.requestorName}</h2>
                      <span className="text-xs text-slate-500">{mrf.requestorDepartment}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {new Date(mrf.requestDate).toLocaleDateString()} • {sideLabel(mrf.requestSide)}
                      {mrf.neededByDate ? ` • Needed by ${new Date(mrf.neededByDate).toLocaleDateString()}` : ""}
                    </div>
                  </div>
                  <StatusPill tone={STATUS_TONE[mrf.status]} text={mrf.status} />
                </div>

                {renderTimeline(mrf)}

                <div className="mt-3 grid gap-3 lg:grid-cols-3">
                  <div className="lg:col-span-2 rounded-md border border-slate-200">
                    <div className="border-b border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
                      Requested Items
                    </div>
                    <div className="divide-y divide-slate-100">
                      {mrf.items.map((item) => (
                        <div key={item.id} className="px-3 py-2 text-sm flex justify-between gap-2">
                          <div>
                            <div className="font-medium text-slate-800">{item.itemName}</div>
                            <div className="text-xs text-slate-500">
                              Requested: {item.requestedQty} {item.unit}
                              {item.availableQty ? ` • Available: ${item.availableQty}` : ""}
                              {item.issuedQty ? ` • Issued: ${item.issuedQty}` : ""}
                            </div>
                            {item.stockNote && <div className="text-xs text-amber-700">{item.stockNote}</div>}
                            {item.remarks && <div className="text-xs text-slate-500">Note: {item.remarks}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="rounded-md border border-slate-200 px-3 py-2 text-sm">
                      <div className="text-xs uppercase tracking-wide text-slate-500">Approvals</div>
                      <div className="mt-1 text-sm text-slate-700">
                        {mrf.requestSide === "OPERATION" ? "Plant Manager" : "Deputy CEO Service"}
                      </div>
                      {mrf.approvedByRole && (
                        <div className="text-xs text-emerald-700">Approved by {mrf.approvedByRole}</div>
                      )}
                      {mrf.status === "REJECTED" && <div className="text-xs text-red-600">Rejected</div>}
                    </div>
                    <div className="rounded-md border border-slate-200 px-3 py-2 text-sm">
                      <div className="text-xs uppercase tracking-wide text-slate-500">Latest SIV</div>
                      {latestSiv ? (
                        <div className="space-y-1">
                          <div className="text-sm font-medium text-slate-800">{latestSiv.sivNumber}</div>
                          <div className="text-xs text-slate-600">Status: {latestSiv.status}</div>
                          {latestSiv.sentToFinanceAt && (
                            <div className="text-xs text-emerald-700">
                              Sent to Finance: {new Date(latestSiv.sentToFinanceAt).toLocaleString()}
                            </div>
                          )}
                          {latestSiv.sentToDepartmentAt && (
                            <div className="text-xs text-emerald-700">
                              Sent to Department: {new Date(latestSiv.sentToDepartmentAt).toLocaleString()}
                            </div>
                          )}
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => (window.location.href = `/inventory/sivs/${latestSiv.id}`)}
                              className="text-blue-600 hover:underline text-xs"
                            >
                              View
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">No SIV yet</div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {canCreate && ["DRAFT", "SUBMITTED"].includes(mrf.status) && (
                    <button
                      onClick={() => submit(mrf.id)}
                      disabled={busyId === mrf.id}
                      className="rounded-md bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Submit to Approver
                    </button>
                  )}

                  {canApprove(mrf) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        className="rounded border border-slate-200 px-2 py-1 text-sm"
                        placeholder="Comment (optional)"
                        value={approvalNotes[mrf.id] ?? ""}
                        onChange={(e) =>
                          setApprovalNotes((prev) => ({ ...prev, [mrf.id]: e.target.value }))
                        }
                      />
                      <button
                        onClick={() => approve(mrf.id, "APPROVE")}
                        disabled={busyId === mrf.id}
                        className="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Approve & Send to Store
                      </button>
                      <button
                        onClick={() => approve(mrf.id, "REJECT")}
                        disabled={busyId === mrf.id}
                        className="rounded-md bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {canStockCheck(mrf) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        className="rounded border border-slate-200 px-2 py-1 text-sm"
                        placeholder="Stock check note"
                        value={stockNote[mrf.id] ?? ""}
                        onChange={(e) => setStockNote((prev) => ({ ...prev, [mrf.id]: e.target.value }))}
                      />
                      <button
                        onClick={() => stockCheck(mrf.id)}
                        disabled={busyId === mrf.id}
                        className="rounded-md bg-amber-600 px-3 py-2 text-sm text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        Run Stock Check
                      </button>
                    </div>
                  )}

                  {canCreateSiv(mrf) && (
                    <div className="w-full rounded-md border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-slate-800">Prepare SIV</div>
                        <button
                          onClick={() => createSivDraft(mrf)}
                          disabled={busyId === mrf.id}
                          className="rounded-md bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Create SIV Draft
                        </button>
                      </div>
                      <div className="mt-2 space-y-2">
                        {mrf.items.map((item) => (
                          <div key={item.id} className="flex items-center gap-2 text-sm">
                            <div className="w-1/2">
                              <div className="font-medium text-slate-800">{item.itemName}</div>
                              <div className="text-xs text-slate-500">
                                Req {item.requestedQty} • Avail {item.availableQty ?? "?"} {item.unit}
                              </div>
                            </div>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={draft.items[item.id] ?? ""}
                              onChange={(e) =>
                                setSivDrafts((prev) => ({
                                  ...prev,
                                  [mrf.id]: {
                                    ...(prev[mrf.id] ?? draft),
                                    items: { ...(prev[mrf.id]?.items ?? draft.items), [item.id]: Number(e.target.value) },
                                    notifyFinance: prev[mrf.id]?.notifyFinance ?? draft.notifyFinance,
                                    notifyDepartment: prev[mrf.id]?.notifyDepartment ?? draft.notifyDepartment,
                                    note: prev[mrf.id]?.note ?? draft.note,
                                  },
                                }))
                              }
                              className="w-24 rounded border border-slate-200 px-2 py-1 text-sm"
                            />
                          </div>
                        ))}
                        <textarea
                          className="w-full rounded border border-slate-200 px-2 py-1 text-sm"
                          placeholder="SIV note (optional)"
                          value={draft.note ?? ""}
                          onChange={(e) =>
                            setSivDrafts((prev) => ({
                              ...prev,
                              [mrf.id]: { ...(prev[mrf.id] ?? draft), note: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                  )}

                  {canFinalizeSiv(mrf) && mrf.sivs[0] && (
                    <div className="w-full rounded-md border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-slate-800">Finalize SIV {mrf.sivs[0].sivNumber}</div>
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={draft.notifyFinance}
                              onChange={(e) =>
                                setSivDrafts((prev) => ({
                                  ...prev,
                                  [mrf.id]: { ...(prev[mrf.id] ?? draft), notifyFinance: e.target.checked },
                                }))
                              }
                            />
                            Send to Finance
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={draft.notifyDepartment}
                              onChange={(e) =>
                                setSivDrafts((prev) => ({
                                  ...prev,
                                  [mrf.id]: { ...(prev[mrf.id] ?? draft), notifyDepartment: e.target.checked },
                                }))
                              }
                            />
                            Send to Dept
                          </label>
                        </div>
                      </div>
                      <div className="mt-2 text-xs text-slate-600">
                        Issued to: {mrf.sivs[0].issuedToName}. Please confirm quantities and distribute copies.
                      </div>
                      <textarea
                        className="mt-2 w-full rounded border border-slate-200 px-2 py-1 text-sm"
                        placeholder="Issuance note (optional)"
                        value={draft.note ?? ""}
                        onChange={(e) =>
                          setSivDrafts((prev) => ({
                            ...prev,
                            [mrf.id]: { ...(prev[mrf.id] ?? draft), note: e.target.value },
                          }))
                        }
                      />
                      <button
                        onClick={() => finalize(mrf)}
                        disabled={busyId === mrf.id}
                        className="mt-2 rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Issue & Distribute SIV
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!mrfs.length && <div className="text-sm text-slate-600">No MRFs yet.</div>}
        </div>
      )}

      {form.open && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-800">New Material Request Form</h3>
                <p className="text-xs text-slate-500">Requestor must be Site Engineer (Operations) and will be the SIV recipient.</p>
              </div>
              <button onClick={() => setForm((prev) => ({ ...prev, open: false }))} className="text-slate-500 hover:text-slate-700">
                ✕
              </button>
            </div>

            {createError && <div className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{createError}</div>}

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div>
                <label className="text-xs text-slate-600">Requestor Name</label>
                <input
                  className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                  value={form.requestorName}
                  onChange={(e) => setForm((prev) => ({ ...prev, requestorName: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">Requestor Department</label>
                <input
                  className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                  value={form.requestorDepartment}
                  onChange={(e) => setForm((prev) => ({ ...prev, requestorDepartment: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">Request Side</label>
                <select
                  className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                  value={form.requestSide}
                  onChange={(e) => setForm((prev) => ({ ...prev, requestSide: e.target.value as MaterialRequestSide }))}
                >
                  <option value="OPERATION">Operation (Plant Manager approves)</option>
                  <option value="OFFICE">Office (Deputy CEO Service approves)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-600">Needed By (optional)</label>
                <input
                  type="date"
                  className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                  value={form.neededByDate}
                  onChange={(e) => setForm((prev) => ({ ...prev, neededByDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-slate-800">Items</div>
                <button
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      items: [...prev.items, { key: randomId(), name: "", unit: "pcs", qty: 1, remarks: "" }],
                    }))
                  }
                  className="text-xs text-blue-600 hover:underline"
                >
                  + Add item
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {form.items.map((item) => (
                  <div key={item.key} className="grid gap-2 rounded-md border border-slate-200 p-3 md:grid-cols-5 md:items-center">
                    <div className="md:col-span-2">
                      <label className="text-xs text-slate-600">Item name</label>
                      <input
                        className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                        value={item.name}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it) => (it.key === item.key ? { ...it, name: e.target.value } : it)),
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-600">Unit</label>
                      <input
                        className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                        value={item.unit}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it) => (it.key === item.key ? { ...it, unit: e.target.value } : it)),
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-600">Qty</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                        value={item.qty}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it) =>
                              it.key === item.key ? { ...it, qty: Number(e.target.value) } : it,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-600">Remarks</label>
                      <input
                        className="mt-1 w-full rounded border border-slate-200 px-3 py-2 text-sm"
                        value={item.remarks ?? ""}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it) =>
                              it.key === item.key ? { ...it, remarks: e.target.value } : it,
                            ),
                          }))
                        }
                      />
                    </div>
                    {form.items.length > 1 && (
                      <button
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.filter((it) => it.key !== item.key),
                          }))
                        }
                        className="text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={() => setForm((prev) => ({ ...prev, open: false }))}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => handleCreate(false)}
                disabled={creating}
                className="rounded-md border border-blue-200 px-4 py-2 text-sm text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                onClick={() => handleCreate(true)}
                disabled={creating}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
