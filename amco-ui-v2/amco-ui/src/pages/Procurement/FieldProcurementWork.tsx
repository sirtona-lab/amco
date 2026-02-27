import { useEffect, useMemo, useState, useCallback } from "react";
import { API_BASE } from "../../lib/config";
import { authFetch } from "../../lib/http";
import { listVendors, type Vendor } from "../../lib/vendors";
import type { PRStage } from "../../lib/prs";

type ReceiptStatus = "uploaded" | "pending" | "non_receipt";

type PrLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number;
  estimatedUnitPrice: number | null;
  estimatedTotalPrice: number | null;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  note: string | null;
};

type PR = {
  id: string;
  refNo: string;
  prDate: string;
  purpose: string;
  stage: PRStage;
  site?: string | null;
  lines: PrLine[];
};

type PaymentSlip = {
  id: string;
  prId: string;
  vendorId: string | null;
  filename: string;
  original: string;
  url: string;
  caption?: string | null;
  vendor?: { id: string; name: string | null } | null;
};

type LineMeta = {
  vendorId?: string;
  vendor?: string;
  vendorBank?: string;
  vendorAccount?: string;
  comment?: string;
  receiptUrl?: string;
  receiptFilename?: string;
  condition?: string;
  actualQty?: number;
  receiptStatus?: ReceiptStatus;
  receiptDueAt?: string;
  financeReceiptNote?: string;
};

type LineForm = {
  vendorId: string | null;
  vendor: string;
  bankName: string;
  bankAccount: string;
  comment: string;
  actualUnit: string;
  actualTotal: string;
  receiptUrl: string | null;
  receiptFilename: string | null;
  actualQty: string;
  receiptStatus: ReceiptStatus;
  receiptDueAt: string;
};

type FormState = Record<string, LineForm>;

const API = API_BASE;
const resolveFileUrl = (path?: string | null) => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = API_BASE.replace(/\/api\/?$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
};

function parseMeta(note: string | null): LineMeta {
  if (!note) return {};
  try {
    const parsed = JSON.parse(note);
    if (parsed && typeof parsed === "object") {
      const meta: LineMeta = {};
      if (typeof parsed.vendorId === "string") meta.vendorId = parsed.vendorId;
      if (typeof parsed.vendor === "string") meta.vendor = parsed.vendor;
      if (typeof parsed.vendorBank === "string") meta.vendorBank = parsed.vendorBank;
      if (typeof parsed.vendorAccount === "string") meta.vendorAccount = parsed.vendorAccount;
      if (typeof parsed.comment === "string") meta.comment = parsed.comment;
      if (typeof parsed.receiptUrl === "string") meta.receiptUrl = parsed.receiptUrl;
      if (typeof parsed.receiptFilename === "string") meta.receiptFilename = parsed.receiptFilename;
      if (typeof parsed.condition === "string") meta.condition = parsed.condition;
      if (typeof parsed.actualQty === "number" && Number.isFinite(parsed.actualQty)) {
        meta.actualQty = parsed.actualQty;
      } else if (typeof parsed.actualQty === "string") {
        const qty = Number(parsed.actualQty);
        if (Number.isFinite(qty)) meta.actualQty = qty;
      }
      if (typeof parsed.receiptStatus === "string") {
        const normalized = parsed.receiptStatus as ReceiptStatus;
        if (["uploaded", "pending", "non_receipt"].includes(normalized)) {
          meta.receiptStatus = normalized;
        }
      }
      if (typeof parsed.receiptDueAt === "string") meta.receiptDueAt = parsed.receiptDueAt;
      if (typeof parsed.financeReceiptNote === "string") meta.financeReceiptNote = parsed.financeReceiptNote;
      return meta;
    }
  } catch (_err) {
    // ignore and fall back below
  }
  return note ? { comment: note } : {};
}

function serializeMeta(meta: LineMeta): string | null {
  const cleaned: Record<string, string> = {};
  if (meta.vendorId?.trim()) cleaned.vendorId = meta.vendorId.trim();
  if (meta.vendor?.trim()) cleaned.vendor = meta.vendor.trim();
  if (meta.vendorBank?.trim()) cleaned.vendorBank = meta.vendorBank.trim();
  if (meta.vendorAccount?.trim()) cleaned.vendorAccount = meta.vendorAccount.trim();
  if (meta.comment?.trim()) cleaned.comment = meta.comment.trim();
  if (meta.receiptUrl) cleaned.receiptUrl = meta.receiptUrl;
  if (meta.receiptFilename) cleaned.receiptFilename = meta.receiptFilename ?? "";
  if (meta.condition?.trim()) cleaned.condition = meta.condition.trim();
  if (typeof meta.actualQty === "number" && Number.isFinite(meta.actualQty)) {
    cleaned.actualQty = meta.actualQty.toString();
  }
  if (meta.receiptStatus) cleaned.receiptStatus = meta.receiptStatus;
  if (meta.receiptDueAt?.trim()) cleaned.receiptDueAt = meta.receiptDueAt.trim();
  if (meta.financeReceiptNote?.trim()) cleaned.financeReceiptNote = meta.financeReceiptNote.trim();
  return Object.keys(cleaned).length ? JSON.stringify(cleaned) : null;
}

const toNumberOrNull = (value: string, fallback: number | null = null): number | null => {
  const trimmed = value.trim();
  if (!trimmed) return fallback ?? null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
};

const buildFormState = (pr: PR): FormState => {
  const state: FormState = {};
  for (const line of pr.lines) {
    const meta = parseMeta(line.note);
    const quantityNumber = Number(line.quantity);
    const defaultActualQty =
      meta.actualQty != null
        ? String(meta.actualQty)
        : Number.isFinite(quantityNumber)
        ? String(quantityNumber)
        : "";
    state[line.id] = {
      vendorId: meta.vendorId ?? null,
      vendor: meta.vendor ?? "",
      bankName: meta.vendorBank ?? "",
      bankAccount: meta.vendorAccount ?? "",
      comment: meta.comment ?? "",
      actualUnit: line.actualUnitPrice != null ? String(line.actualUnitPrice) : "",
      actualTotal: line.actualTotalPrice != null ? String(line.actualTotalPrice) : "",
      receiptUrl: meta.receiptUrl ?? null,
      receiptFilename: meta.receiptFilename ?? null,
      actualQty: defaultActualQty,
      receiptStatus: meta.receiptStatus ?? (meta.receiptUrl ? "uploaded" : "pending"),
      receiptDueAt: meta.receiptDueAt ?? "",
    };
  }
  return state;
};

const cloneState = (state: FormState | undefined): FormState => {
  if (!state) return {};
  return Object.fromEntries(Object.entries(state).map(([lineId, form]) => [lineId, { ...form }])) as FormState;
};

const cloneForms = (forms: Record<string, FormState>): Record<string, FormState> =>
  Object.fromEntries(Object.entries(forms).map(([prId, map]) => [prId, cloneState(map)]));

const FOLLOW_UP_DAYS = 3;
const makeDefaultFollowUpDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + FOLLOW_UP_DAYS);
  return date.toISOString().slice(0, 10);
};

function StatusHint({ dueDate }: { dueDate: string }) {
  if (!dueDate) {
    return <div className="text-xs text-amber-600">Set a follow-up date so reminders appear on dashboards.</div>;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  const overdue = due < today;
  const formatted = due.toLocaleDateString();
  return (
    <div className={`text-xs ${overdue ? "text-rose-600" : "text-amber-600"}`}>
      {overdue ? `Follow-up overdue since ${formatted}` : `Follow up by ${formatted}`}
    </div>
  );
}

const createEmptyLineForm = (): LineForm => ({
  vendorId: null,
  vendor: "",
  bankName: "",
  bankAccount: "",
  comment: "",
  actualUnit: "",
  actualTotal: "",
  receiptUrl: null,
  receiptFilename: null,
  actualQty: "",
  receiptStatus: "pending",
  receiptDueAt: "",
});

export default function FieldProcurementWork() {
  const [prs, setPRs] = useState<PR[]>([]);
  const [forms, setForms] = useState<Record<string, FormState>>({});
  const [baseline, setBaseline] = useState<Record<string, FormState>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [vendorsError, setVendorsError] = useState<string | null>(null);
  const [paymentSlips, setPaymentSlips] = useState<Record<string, PaymentSlip[]>>({});

  const fieldPRs = useMemo(() => prs.filter((p) => p.stage === "FieldProcurement"), [prs]);

  const loadPaymentSlips = useCallback(async (prId: string) => {
    try {
      const res = await authFetch(`${API}/prs/${prId}/payment-slips`);
      if (!res.ok) return;
      const list: PaymentSlip[] = await res.json();
      setPaymentSlips((prev) => ({ ...prev, [prId]: list }));
    } catch (_err) {
      // ignore
    }
  }, []);

  const applySnapshot = useCallback((snapshot: PR) => {
    setPRs((prev) => {
      let found = false;
      const next = prev.map((p) => {
        if (p.id === snapshot.id) {
          found = true;
          return snapshot;
        }
        return p;
      });
      if (found) return next;
      return [...prev, snapshot];
    });
    const refreshed = buildFormState(snapshot);
    setForms((prev) => ({ ...prev, [snapshot.id]: cloneState(refreshed) }));
    setBaseline((prev) => ({ ...prev, [snapshot.id]: cloneState(refreshed) }));
    loadPaymentSlips(snapshot.id);
  }, [loadPaymentSlips]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${API}/prs/my-queue`);
      if (!res.ok) throw new Error(await res.text());
      const data: PR[] = await res.json();
      setPRs(data);

      const initial: Record<string, FormState> = {};
      data
        .filter((p) => p.stage === "FieldProcurement")
        .forEach((pr) => {
          initial[pr.id] = buildFormState(pr);
        });
      setForms(initial);
      setBaseline(cloneForms(initial));
      setPaymentSlips({});
      await Promise.all(
        data
          .filter((p) => p.stage === "FieldProcurement")
          .map((pr) => loadPaymentSlips(pr.id)),
      );
      setExpanded((prev) => (prev && initial[prev] ? prev : null));
      setSaving({});
      setSending({});
      setUploading({});
    } catch (err: any) {
      setError(err?.message ?? "Failed to load purchase requisitions");
    } finally {
      setLoading(false);
    }
  };

  const handleVendorSelect = (prId: string, lineId: string, vendorId: string) => {
    const vendorRecord = vendors.find((v) => v.id === vendorId);
    setForms((prev) => {
      const next = cloneState(prev[prId]);
      const existing = next[lineId] ?? createEmptyLineForm();
      if (vendorRecord) {
        next[lineId] = {
          ...existing,
          vendorId: vendorRecord.id,
          vendor: vendorRecord.name,
          bankName: vendorRecord.bankName ?? "",
          bankAccount: vendorRecord.bankAccount ?? "",
        };
      } else {
        next[lineId] = {
          ...existing,
          vendorId: null,
        };
      }
      return { ...prev, [prId]: next };
    });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getVendorSlip = useCallback(
    (prId: string, vendorId: string | null, vendorName: string) => {
      const list = paymentSlips[prId] ?? [];
      if (vendorId) {
        const byId = list.find((slip) => slip.vendorId === vendorId);
        if (byId) return byId;
      }
      const normalized = vendorName.trim().toLowerCase();
      if (!normalized) return null;
      return list.find((slip) => slip.vendor?.name?.trim().toLowerCase() === normalized);
    },
    [paymentSlips],
  );

  const fetchVendors = useCallback(async () => {
    setVendorsLoading(true);
    setVendorsError(null);
    try {
      const data = await listVendors();
      setVendors(data);
    } catch (err: any) {
      setVendorsError(err?.message ?? "Failed to load vendors");
    } finally {
      setVendorsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  useEffect(() => {
    const listener = () => {
      fetchVendors();
    };
    window.addEventListener("vendors:refresh", listener);
    return () => window.removeEventListener("vendors:refresh", listener);
  }, [fetchVendors]);

  const vendorMap = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors]);

  const syncStateWithVendors = useCallback(
    (state: Record<string, FormState>) => {
      let changed = false;
      const next: Record<string, FormState> = {};
      for (const [prId, lines] of Object.entries(state)) {
        let prChanged = false;
        const patches: Record<string, LineForm> = {};
        for (const [lineId, form] of Object.entries(lines)) {
          if (!form.vendorId) continue;
          const vendorRecord = vendorMap.get(form.vendorId);
          if (!vendorRecord) continue;
          const desiredVendor = vendorRecord.name ?? form.vendor;
          const desiredBankName = vendorRecord.bankName ?? "";
          const desiredBankAccount = vendorRecord.bankAccount ?? "";
          if (
            form.vendor !== desiredVendor ||
            form.bankName !== desiredBankName ||
            form.bankAccount !== desiredBankAccount
          ) {
            patches[lineId] = {
              ...form,
              vendor: desiredVendor,
              bankName: desiredBankName,
              bankAccount: desiredBankAccount,
            };
            prChanged = true;
          }
        }
        if (prChanged) {
          changed = true;
          next[prId] = { ...lines, ...patches };
        } else {
          next[prId] = lines;
        }
      }
      return changed ? next : state;
    },
    [vendorMap],
  );

  useEffect(() => {
    setForms((prev) => syncStateWithVendors(prev));
    setBaseline((prev) => syncStateWithVendors(prev));
  }, [syncStateWithVendors]);

  const toggleExpand = (prId: string) => {
    setExpanded((prev) => (prev === prId ? null : prId));
  };

  const updateForm = (
    prId: string,
    lineId: string,
    field: keyof LineForm,
    value: string,
    quantity: number,
  ) => {
    setForms((prev) => {
      const next = cloneState(prev[prId]);
      const existing = next[lineId] ?? createEmptyLineForm();
      const updated = { ...existing, [field]: value } as LineForm;
      if (field === "actualUnit") {
        const num = Number(value);
        const qtyBasis = Number(updated.actualQty);
        const effectiveQty = Number.isFinite(qtyBasis) ? qtyBasis : quantity;
        if (Number.isFinite(num) && Number.isFinite(effectiveQty) && effectiveQty > 0) {
          updated.actualTotal = (num * effectiveQty).toFixed(2);
        }
      }
      if (field === "receiptStatus") {
        const nextStatus = value as ReceiptStatus;
        updated.receiptStatus = nextStatus;
        if (nextStatus !== "pending") {
          updated.receiptDueAt = "";
        } else if (!updated.receiptDueAt) {
          updated.receiptDueAt = makeDefaultFollowUpDate();
        }
      }
      if (field === "receiptDueAt") {
        updated.receiptDueAt = value;
      }
      if (field === "vendor") {
        updated.vendorId = null;
        if (!value.trim()) {
          updated.bankName = "";
          updated.bankAccount = "";
        }
      }
      next[lineId] = updated;
      return { ...prev, [prId]: next };
    });
  };

  const hasChanges = (prId: string) => {
    const current = forms[prId];
    const base = baseline[prId];
    if (!current || !base) return false;
    return Object.entries(current).some(([lineId, form]) => {
      const ref = base[lineId];
      if (!ref) return true;
      return (
        (form.vendorId || "") !== (ref.vendorId || "") ||
        form.vendor.trim() !== ref.vendor.trim() ||
        form.bankName.trim() !== ref.bankName.trim() ||
        form.bankAccount.trim() !== ref.bankAccount.trim() ||
        form.comment.trim() !== ref.comment.trim() ||
        form.actualUnit.trim() !== ref.actualUnit.trim() ||
        form.actualTotal.trim() !== ref.actualTotal.trim() ||
        form.actualQty.trim() !== ref.actualQty.trim() ||
        form.receiptStatus !== ref.receiptStatus ||
        form.receiptDueAt.trim() !== ref.receiptDueAt.trim() ||
        (form.receiptUrl || "") !== (ref.receiptUrl || "") ||
        (form.receiptFilename || "") !== (ref.receiptFilename || "")
      );
    });
  };

  const saveChanges = async (pr: PR) => {
    const current = forms[pr.id];
    const base = baseline[pr.id];
    if (!current || !base) return;

    const patches = pr.lines
      .map((line) => {
        const form = current[line.id];
        const ref = base[line.id];
        if (!form || !ref) return null;

        const quantity = Number(line.quantity);
        const actualUnit = toNumberOrNull(form.actualUnit);
        const qtyForTotals = (() => {
          const parsed = toNumberOrNull(form.actualQty);
          if (parsed != null) return parsed;
          return Number.isFinite(quantity) ? quantity : null;
        })();
        const actualTotal = toNumberOrNull(
          form.actualTotal,
          actualUnit != null && qtyForTotals != null ? Number((actualUnit * qtyForTotals).toFixed(2)) : null,
        );

        const baseMeta = parseMeta(line.note);
        const meta: LineMeta = {
          ...baseMeta,
          vendorId: form.vendorId ?? undefined,
          vendor: form.vendor,
          vendorBank: form.bankName || undefined,
          vendorAccount: form.bankAccount || undefined,
          comment: form.comment,
          receiptUrl: form.receiptUrl ?? undefined,
          receiptFilename: form.receiptFilename ?? undefined,
        };
        const actualQtyValue = toNumberOrNull(form.actualQty);
        if (actualQtyValue != null) {
          meta.actualQty = actualQtyValue;
        } else if (meta.actualQty != null) {
          delete meta.actualQty;
        }
        meta.receiptStatus = form.receiptStatus;
        if (form.receiptStatus === "pending" && form.receiptDueAt.trim()) {
          meta.receiptDueAt = form.receiptDueAt.trim();
        } else {
          delete meta.receiptDueAt;
        }

        const noteString = serializeMeta(meta);

        const changed =
          (form.vendorId || "") !== (ref.vendorId || "") ||
          form.vendor.trim() !== ref.vendor.trim() ||
          form.bankName.trim() !== ref.bankName.trim() ||
          form.bankAccount.trim() !== ref.bankAccount.trim() ||
          form.comment.trim() !== ref.comment.trim() ||
          form.actualUnit.trim() !== ref.actualUnit.trim() ||
          form.actualTotal.trim() !== ref.actualTotal.trim() ||
          form.actualQty.trim() !== ref.actualQty.trim() ||
          form.receiptStatus !== ref.receiptStatus ||
          form.receiptDueAt.trim() !== ref.receiptDueAt.trim() ||
          (form.receiptUrl || "") !== (ref.receiptUrl || "") ||
          (form.receiptFilename || "") !== (ref.receiptFilename || "");

        if (!changed) return null;

        const patch: Record<string, any> = { id: line.id };
        patch.actualUnitPrice = actualUnit;
        patch.actualTotalPrice = actualTotal;
        patch.note = noteString;
        return patch;
      })
      .filter(Boolean);

    if (!patches.length) return;

    setSaving((prev) => ({ ...prev, [pr.id]: true }));
    try {
      const res = await authFetch(`${API}/prs/${pr.id}/lines`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: patches }),
      });
      if (!res.ok) throw new Error(await res.text());
      const updated: PR = await res.json();
      applySnapshot(updated);
    } catch (err: any) {
      alert(err?.message ?? "Failed to save field procurement updates");
    } finally {
      setSaving((prev) => ({ ...prev, [pr.id]: false }));
    }
  };

  const submitToFinance = async (pr: PR, comment?: string) => {
    setSending((prev) => ({ ...prev, [pr.id]: true }));
    try {
      const res = await authFetch(`${API}/prs/${pr.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: comment?.trim() || undefined }),
      });
      if (!res.ok) throw new Error(await res.text());
      await load();
    } catch (err: any) {
      alert(err?.message ?? "Failed to forward to Finance");
    } finally {
      setSending((prev) => ({ ...prev, [pr.id]: false }));
    }
  };

  const uploadReceipt = async (pr: PR, line: PrLine, file: File) => {
    setUploading((prev) => ({ ...prev, [line.id]: true }));
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await authFetch(`${API}/prs/${pr.id}/lines/${line.id}/receipt`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(await res.text());
      const payload: { line: PrLine } = await res.json();
      setPRs((prev) =>
        prev.map((p) =>
          p.id === pr.id
            ? {
                ...p,
                lines: p.lines.map((l) =>
                  l.id === line.id
                    ? {
                        ...l,
                        note: payload.line.note,
                        actualUnitPrice: payload.line.actualUnitPrice,
                        actualTotalPrice: payload.line.actualTotalPrice,
                      }
                    : l,
                ),
              }
            : p,
        ),
      );
      const meta = parseMeta(payload.line.note);
      setForms((prev) => {
        const next = cloneState(prev[pr.id]);
        const existing = next[line.id] ?? createEmptyLineForm();
        const qtyNumber = Number(line.quantity);
        const defaultQty =
          meta.actualQty != null
            ? String(meta.actualQty)
            : Number.isFinite(qtyNumber)
            ? String(qtyNumber)
            : existing.actualQty;
        next[line.id] = {
          ...existing,
          vendorId: meta.vendorId ?? existing.vendorId,
          vendor: meta.vendor ?? existing.vendor,
          bankName: meta.vendorBank ?? existing.bankName,
          bankAccount: meta.vendorAccount ?? existing.bankAccount,
          actualUnit:
            payload.line.actualUnitPrice != null ? String(payload.line.actualUnitPrice) : existing.actualUnit,
          actualTotal:
            payload.line.actualTotalPrice != null ? String(payload.line.actualTotalPrice) : existing.actualTotal,
          receiptUrl: meta.receiptUrl ?? null,
          receiptFilename: meta.receiptFilename ?? null,
          actualQty: defaultQty,
          receiptStatus: meta.receiptStatus ?? "uploaded",
          receiptDueAt: meta.receiptDueAt ?? "",
        };
        return { ...prev, [pr.id]: next };
      });
      setBaseline((prev) => {
        const next = cloneState(prev[pr.id]);
        if (next[line.id]) {
          const qtyNumber = Number(line.quantity);
          const defaultQty =
            meta.actualQty != null
              ? String(meta.actualQty)
              : Number.isFinite(qtyNumber)
              ? String(qtyNumber)
              : next[line.id].actualQty;
          next[line.id] = {
            ...next[line.id],
            vendorId: meta.vendorId ?? next[line.id].vendorId,
            vendor: meta.vendor ?? next[line.id].vendor,
            bankName: meta.vendorBank ?? next[line.id].bankName,
            bankAccount: meta.vendorAccount ?? next[line.id].bankAccount,
            actualUnit:
              payload.line.actualUnitPrice != null ? String(payload.line.actualUnitPrice) : next[line.id].actualUnit,
            actualTotal:
              payload.line.actualTotalPrice != null ? String(payload.line.actualTotalPrice) : next[line.id].actualTotal,
            receiptUrl: meta.receiptUrl ?? null,
            receiptFilename: meta.receiptFilename ?? null,
            actualQty: defaultQty,
            receiptStatus: meta.receiptStatus ?? "uploaded",
            receiptDueAt: meta.receiptDueAt ?? "",
          };
          return { ...prev, [pr.id]: next };
        }
        return prev;
      });
    } catch (err: any) {
      alert(err?.message ?? "Failed to upload receipt");
    } finally {
      setUploading((prev) => ({ ...prev, [line.id]: false }));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Field Procurement Workspace</h1>
          <p className="mt-1 text-sm text-gray-500">
            Upload vendor receipts, capture actual costs, and forward completed requisitions to Finance.
          </p>
        </div>
        <button
          onClick={load}
          className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black"
        >
          Refresh
        </button>
      </div>

      {loading && <div className="mb-4 text-sm text-gray-500">Loading requisitions…</div>}
      {error && <div className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</div>}
      {!loading && !error && fieldPRs.length === 0 && (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-gray-500">
          No requisitions are waiting in Field Procurement.
        </div>
      )}

      <div className="space-y-6">
        {fieldPRs.map((pr) => {
          const current = forms[pr.id] ?? {};
          const busySave = saving[pr.id];
          const busySend = sending[pr.id];
          const dirty = hasChanges(pr.id);
          return (
            <div key={pr.id} className="rounded-2xl border bg-white shadow-sm">
              <button
                onClick={() => toggleExpand(pr.id)}
                className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-gray-50"
              >
                <div>
                  <div className="text-sm font-semibold text-gray-900">{pr.refNo}</div>
                  <div className="text-xs text-gray-500">
                    {new Date(pr.prDate).toLocaleString()} • {pr.purpose || "No purpose provided"}
                  </div>
                </div>
                <div className="text-xs text-gray-500">{expanded === pr.id ? "Hide" : "Open"}</div>
              </button>

              {expanded === pr.id && (
                <div className="border-t px-5 py-5">
                  <div className="space-y-4">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-100 text-gray-600">
                        <tr>
                          <th className="px-3 py-2 text-left">Item</th>
                          <th className="px-3 py-2 text-left">Vendor</th>
                          <th className="px-3 py-2 text-left">Notes</th>
                          <th className="px-3 py-2 text-right">Actual U.Price</th>
                          <th className="px-3 py-2 text-right">Actual Qty</th>
                          <th className="px-3 py-2 text-right">Actual T.Price</th>
                          <th className="px-3 py-2 text-left">Receipt Status</th>
                          <th className="px-3 py-2 text-left">Receipt File</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {pr.lines.map((line) => {
                          const quantity = Number(line.quantity);
                          const form = current[line.id] ?? createEmptyLineForm();
                          const meta = parseMeta(line.note);
                          const vendorNameForMatch = form.vendor?.trim() || meta.vendor?.trim() || "";
                          const vendorSlip = getVendorSlip(pr.id, form.vendorId ?? meta.vendorId ?? null, vendorNameForMatch);
                          const vendorSlipUrl = resolveFileUrl(vendorSlip?.url);
                          const uploadBusy = uploading[line.id];
                          return (
                            <tr key={line.id} className="align-top">
                              <td className="px-3 py-3">
                                <div className="font-medium text-gray-900">{line.itemType}</div>
                                <div className="text-xs text-gray-500">
                                  {Number.isFinite(quantity) ? quantity : line.quantity} {line.unit}
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="space-y-1">
                                  <select
                                    value={form.vendorId ?? ""}
                                    onChange={(e) => handleVendorSelect(pr.id, line.id, e.target.value)}
                                    className="w-full rounded-lg border px-2 py-1 text-sm bg-white"
                                  >
                                    <option value="">{vendorsLoading ? "Loading vendors…" : "Select vendor"}</option>
                                    {vendors.map((vendor) => (
                                      <option key={vendor.id} value={vendor.id}>
                                        {vendor.name}
                                        {vendor.bankName ? ` • ${vendor.bankName}` : ""}
                                      </option>
                                    ))}
                                  </select>
                                  {vendorsError && (
                                    <div className="flex items-center justify-between text-xs text-rose-600">
                                      <span>{vendorsError}</span>
                                      <button
                                        type="button"
                                        onClick={fetchVendors}
                                        className="font-semibold underline"
                                      >
                                        Retry
                                      </button>
                                    </div>
                                  )}
                                  <input
                                    value={form.vendor}
                                    onChange={(e) => updateForm(pr.id, line.id, "vendor", e.target.value, quantity)}
                                    className="w-full rounded-lg border px-2 py-1 text-sm"
                                    placeholder="Vendor name"
                                  />
                                  <input
                                    value={form.bankName}
                                    onChange={(e) => updateForm(pr.id, line.id, "bankName", e.target.value, quantity)}
                                    className="w-full rounded-lg border px-2 py-1 text-sm"
                                    placeholder="Bank name"
                                  />
                                  <input
                                    value={form.bankAccount}
                                    onChange={(e) => updateForm(pr.id, line.id, "bankAccount", e.target.value, quantity)}
                                    className="w-full rounded-lg border px-2 py-1 text-sm"
                                    placeholder="Account number"
                                  />
                                  <div className="rounded-lg border border-dashed px-2 py-1 text-xs text-gray-600">
                                    <div className="font-semibold text-gray-700">Payment slip</div>
                                    {vendorSlip && vendorSlipUrl ? (
                                      <div className="space-y-1">
                                        <a
                                          href={vendorSlipUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-indigo-600 hover:underline truncate"
                                        >
                                          {vendorSlip.original || vendorSlip.filename}
                                        </a>
                                        {vendorSlip.caption && (
                                          <div className="text-gray-500 text-xs">{vendorSlip.caption}</div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="text-gray-400">No payment slip uploaded</div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <textarea
                                  value={form.comment}
                                  onChange={(e) => updateForm(pr.id, line.id, "comment", e.target.value, quantity)}
                                  className="w-full rounded-lg border px-2 py-1 text-sm"
                                  rows={2}
                                  placeholder="Notes"
                                />
                              </td>
                              <td className="px-3 py-3 text-right">
                                <input
                                  value={form.actualUnit}
                                  onChange={(e) => updateForm(pr.id, line.id, "actualUnit", e.target.value, quantity)}
                                  type="number"
                                  step="0.01"
                                  className="w-24 rounded-lg border px-2 py-1 text-right"
                                  placeholder="0.00"
                                />
                              </td>
                              <td className="px-3 py-3 text-right">
                                <input
                                  value={form.actualQty}
                                  onChange={(e) => updateForm(pr.id, line.id, "actualQty", e.target.value, quantity)}
                                  type="number"
                                  step="0.01"
                                  className="w-24 rounded-lg border px-2 py-1 text-right"
                                  placeholder="Qty"
                                />
                              </td>
                              <td className="px-3 py-3 text-right text-gray-900">
                                {form.actualTotal && form.actualTotal.trim()
                                  ? Number(form.actualTotal).toLocaleString(undefined, {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })
                                  : "0.00"}
                              </td>
                              <td className="px-3 py-3">
                                <div className="space-y-1">
                                  <select
                                    value={form.receiptStatus}
                                    onChange={(e) => updateForm(pr.id, line.id, "receiptStatus", e.target.value, quantity)}
                                    className="w-full rounded-lg border px-2 py-1 text-sm bg-white"
                                  >
                                    <option value="uploaded">Receipt uploaded</option>
                                    <option value="pending">Receipt pending</option>
                                    <option value="non_receipt">Non-receipt item</option>
                                  </select>
                                  {form.receiptStatus === "pending" && (
                                    <div className="space-y-1">
                                      <input
                                        type="date"
                                        value={form.receiptDueAt}
                                        onChange={(e) => updateForm(pr.id, line.id, "receiptDueAt", e.target.value, quantity)}
                                        className="w-full rounded-lg border px-2 py-1 text-sm"
                                        min={new Date().toISOString().slice(0, 10)}
                                      />
                                      <StatusHint dueDate={form.receiptDueAt} />
                                    </div>
                                  )}
                                  {form.receiptStatus === "non_receipt" && (
                                    <div className="text-xs text-amber-600">
                                      Marked as a non-receipt item.
                                    </div>
                                  )}
                                  {form.receiptStatus !== "uploaded" && (
                                    <div className="text-xs text-amber-600">
                                      Finance officer will review and record notes for this line.
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="space-y-2">
                                  {form.receiptUrl ? (
                                    <a
                                      href={form.receiptUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block text-xs text-indigo-600 hover:underline"
                                    >
                                      {form.receiptFilename ?? "View receipt"}
                                    </a>
                                  ) : (
                                    <div className="text-xs text-gray-400">No receipt uploaded</div>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*,application/pdf"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        uploadReceipt(pr, line, file);
                                        e.target.value = "";
                                      }
                                    }}
                                    disabled={uploadBusy}
                                    className="block w-full text-xs text-gray-600"
                                  />
                                  {uploadBusy && <div className="text-xs text-gray-400">Uploading…</div>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    <div className="flex flex-wrap justify-between gap-3 border-t pt-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => saveChanges(pr)}
                          disabled={!dirty || busySave}
                          className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {busySave ? "Saving…" : "Save item updates"}
                        </button>
                        <button
                          onClick={() => setForms((prev) => ({ ...prev, [pr.id]: cloneState(baseline[pr.id]) }))}
                          disabled={!dirty || busySave}
                          className="rounded-lg border px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Reset
                        </button>
                      </div>
                      <button
                        onClick={() => submitToFinance(pr)}
                        disabled={busySend}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busySend ? "Sending…" : "Send to Finance"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
