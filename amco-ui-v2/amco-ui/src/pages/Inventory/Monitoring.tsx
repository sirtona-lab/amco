import { useCallback, useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { today } from "./lib/domain";
import {
  listInventory,
  listInventoryMovements,
  createInventoryMovement,
  updateInventoryMovement,
  type InventoryItem,
  type InventoryMovementRecord,
  type UpdateInventoryMovementPayload,
} from "../../lib/inventory";

const MOVE_TYPES = ["Issue", "Receipt", "Return", "Adjust"] as const;
const DEPARTMENTS = ["Operation", "Office"] as const;
const STATUS_OPTIONS = ["Pending", "Posted", "Voided"] as const;

export type MoveType = (typeof MOVE_TYPES)[number];
export type Dept = (typeof DEPARTMENTS)[number];
export type PostStatus = (typeof STATUS_OPTIONS)[number];
type ViewMode = "ledger" | "sku";

type MovementRow = {
  id: string;
  itemId?: string | null;
  date: string;
  type: MoveType;
  department: Dept;
  reference: string;
  sku: string;
  name: string;
  bin: string;
  qtyIn: number;
  qtyOut: number;
  balance: number | null;
  status: PostStatus;
  createdAt?: string;
  updatedAt?: string;
  item?: InventoryMovementRecord["item"];
};

type MovementDraft = {
  itemId?: string | null;
  date: string;
  type: MoveType;
  department: Dept;
  reference: string;
  sku: string;
  name: string;
  bin: string;
  qtyIn: number;
  qtyOut: number;
  status: PostStatus;
};

type ComputedRow = MovementRow & {
  balanceComputed: number;
  dateKey: string;
};

type SkuAggregate = {
  sku: string;
  name: string;
  bins: string[];
  totalIn: number;
  totalOut: number;
  netChange: number;
  lastBalance: number;
  lastDate: string;
  statusLabel: string;
  stock?: number;
  projected: number | null;
};

const fmt = (n: number) => Number(n || 0).toLocaleString("en-ET");

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportPDF(title: string, head: string[], body: any[][], file: string) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(title, 40, 40);
  // @ts-ignore
  doc.autoTable({ head: [head], body, startY: 60, styles: { fontSize: 9, cellPadding: 6 }, headStyles: { fillColor: [53, 116, 130] } });
  doc.save(file);
}

function usePager<T>(rows: T[]) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  useEffect(() => setPage(1), [rows]);
  const count = Math.max(1, Math.ceil(rows.length / size));
  const paged = useMemo(() => rows.slice((page - 1) * size, page * size), [rows, page, size]);
  return { page, setPage, size, setSize, count, paged };
}

const toDateKey = (iso: string) => iso.slice(0, 10);

const normalizeMovement = (row: InventoryMovementRecord): MovementRow => {
  const safeType = MOVE_TYPES.includes(row.type as MoveType) ? (row.type as MoveType) : "Adjust";
  const safeDept = DEPARTMENTS.includes(row.department as Dept) ? (row.department as Dept) : "Operation";
  const safeStatus = STATUS_OPTIONS.includes(row.status as PostStatus) ? (row.status as PostStatus) : "Pending";
  return {
    id: row.id,
    itemId: row.itemId ?? null,
    date: row.date,
    type: safeType,
    department: safeDept,
    reference: row.reference ?? "",
    sku: row.sku ?? "",
    name: row.name,
    bin: row.bin ?? "",
    qtyIn: Number(row.qtyIn ?? 0),
    qtyOut: Number(row.qtyOut ?? 0),
    balance: row.balance != null ? Number(row.balance) : null,
    status: safeStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    item: row.item ?? undefined,
  };
};

const initialDraft = (): MovementDraft => ({
  itemId: undefined,
  date: today(),
  type: "Receipt",
  department: "Operation",
  reference: "",
  sku: "",
  name: "",
  bin: "",
  qtyIn: 0,
  qtyOut: 0,
  status: "Pending",
});

function exportSkuCsv(rows: SkuAggregate[]) {
  const head = "SKU,Name,Bins,Inbound,Outbound,Net Change,Last Balance,On Hand,Projected,Status,Last Movement";
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [
      r.sku,
      r.name,
      r.bins.join(" / ") || "-",
      r.totalIn,
      r.totalOut,
      r.netChange,
      r.lastBalance,
      r.stock ?? "",
      r.projected ?? "",
      r.statusLabel,
      r.lastDate,
    ]
      .map(esc)
      .join(","),
  );
  downloadText([head, ...lines].join("\n"), `stock_summary_${today()}.csv`);
}

export default function Monitoring() {
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryById, setInventoryById] = useState<Record<string, InventoryItem>>({});
  const [inventoryByCode, setInventoryByCode] = useState<Record<string, InventoryItem>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>("ledger");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string>("");
  const [department, setDepartment] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<MovementDraft>(() => initialDraft());
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [rowBusy, setRowBusy] = useState<Record<string, boolean>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [items, records] = await Promise.all([
        listInventory(),
        listInventoryMovements({ take: 500 }),
      ]);
      const byId: Record<string, InventoryItem> = {};
      const byCode: Record<string, InventoryItem> = {};
      items.forEach((item) => {
        byId[item.id] = item;
        if (item.code) {
          byCode[item.code] = item;
        }
      });
      setInventoryItems(items);
      setInventoryById(byId);
      setInventoryByCode(byCode);
      setMovements(records.map(normalizeMovement));
    } catch (err: any) {
      setError(err?.message ?? "Failed to load inventory movements");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const computedRows = useMemo<ComputedRow[]>(() => {
    const sorted = [...movements].sort((a, b) => {
      const timeDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.id.localeCompare(b.id);
    });
    const balanceMap = new Map<string, number>();
    return sorted.map((row) => {
      const skuKey = row.sku || row.item?.code || row.itemId || row.id;
      const prev = balanceMap.get(skuKey) ?? 0;
      const nextComputed = prev + row.qtyIn - row.qtyOut;
      balanceMap.set(skuKey, nextComputed);
      return {
        ...row,
        balanceComputed: row.balance ?? nextComputed,
        dateKey: toDateKey(row.date),
      };
    });
  }, [movements]);

  const filtered = useMemo(() =>
    computedRows.filter((row) => {
      if (search.trim()) {
        const haystack = `${row.reference} ${row.sku} ${row.name} ${row.bin}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      if (type && row.type !== type) return false;
      if (department && row.department !== department) return false;
      if (status && row.status !== status) return false;
      if (from && row.dateKey < from) return false;
      if (to && row.dateKey > to) return false;
      return true;
    }),
  [computedRows, search, type, department, status, from, to]);

  const pager = usePager(filtered);

  const totals = useMemo(() => {
    const inbound = filtered.reduce((sum, r) => sum + r.qtyIn, 0);
    const outbound = filtered.reduce((sum, r) => sum + r.qtyOut, 0);
    const net = inbound - outbound;
    const posted = filtered.filter((r) => r.status === "Posted").length;
    const pending = filtered.filter((r) => r.status !== "Posted").length;
    const skuSet = new Set(filtered.map((r) => r.sku || r.item?.code || r.id));
    return { inbound, outbound, net, posted, pending, skuCount: skuSet.size };
  }, [filtered]);

  const aggregatedBySku = useMemo<SkuAggregate[]>(() => {
    const map = new Map<
      string,
      {
        sku: string;
        name: string;
        bins: Set<string>;
        totalIn: number;
        totalOut: number;
        lastBalance: number;
        lastDate: string;
        statuses: Set<PostStatus>;
      }
    >();

    filtered.forEach((row) => {
      const skuKey = row.sku || row.item?.code || row.id;
      if (!map.has(skuKey)) {
        map.set(skuKey, {
          sku: skuKey,
          name: row.name,
          bins: new Set(row.bin ? [row.bin] : []),
          totalIn: 0,
          totalOut: 0,
          lastBalance: row.balanceComputed,
          lastDate: row.dateKey,
          statuses: new Set([row.status]),
        });
      }
      const entry = map.get(skuKey)!;
      if (row.bin) entry.bins.add(row.bin);
      entry.totalIn += row.qtyIn;
      entry.totalOut += row.qtyOut;
      entry.statuses.add(row.status);
      if (row.balanceComputed > entry.lastBalance) {
        entry.lastBalance = row.balanceComputed;
      }
      if (row.dateKey > entry.lastDate) {
        entry.lastDate = row.dateKey;
      }
      if (row.name) {
        entry.name = row.name;
      }
    });

    return Array.from(map.values())
      .map((entry) => {
        const bins = Array.from(entry.bins);
        const netChange = entry.totalIn - entry.totalOut;
        const sourceItem = inventoryByCode[entry.sku];
        const stock = sourceItem?.stock ?? null;
        const projected = stock != null ? stock + netChange : null;
        const [firstStatus] = entry.statuses;
        return {
          sku: entry.sku,
          name: entry.name,
          bins,
          totalIn: entry.totalIn,
          totalOut: entry.totalOut,
          netChange,
          lastBalance: entry.lastBalance,
          lastDate: entry.lastDate,
          statusLabel: entry.statuses.size === 1 && firstStatus ? firstStatus : "Mixed",
          stock: stock ?? undefined,
          projected,
        };
      })
      .sort((a, b) => b.totalIn + b.totalOut - (a.totalIn + a.totalOut));
  }, [filtered, inventoryByCode]);

  const lowStockCount = useMemo(
    () => aggregatedBySku.filter((entry) => entry.projected != null && entry.projected < 0).length,
    [aggregatedBySku],
  );

  const summaryCards = useMemo(() => {
    const cards: Array<{ label: string; value: string; tone?: string; helper?: string }> = [
      {
        label: "Inbound quantity",
        value: fmt(totals.inbound),
        tone: "text-emerald-600",
      },
      {
        label: "Outbound quantity",
        value: fmt(totals.outbound),
        tone: "text-rose-600",
      },
      {
        label: "Net change",
        value: fmt(totals.net),
        tone: totals.net >= 0 ? "text-emerald-700" : "text-rose-700",
      },
      {
        label: "Unique SKUs",
        value: totals.skuCount.toLocaleString(),
        helper: `${totals.posted} posted / ${totals.pending} pending`,
      },
    ];
    if (Object.keys(inventoryByCode).length) {
      cards.push({
        label: "At-risk items",
        value: lowStockCount.toLocaleString(),
        helper: "Projected balance below zero",
        tone: lowStockCount > 0 ? "text-amber-600" : "text-emerald-600",
      });
    }
    return cards;
  }, [inventoryByCode, lowStockCount, totals]);

  const clearFilters = () => {
    setSearch("");
    setType("");
    setDepartment("");
    setStatus("");
    setFrom("");
    setTo("");
  };

  const handleRowUpdate = async (id: string, patch: UpdateInventoryMovementPayload) => {
    setRowBusy((prev) => ({ ...prev, [id]: true }));
    try {
      const updated = await updateInventoryMovement(id, patch);
      setMovements((prev) => prev.map((row) => (row.id === id ? normalizeMovement(updated) : row)));
    } catch (err: any) {
      alert(err?.message ?? "Failed to update movement");
    } finally {
      setRowBusy((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  // legacy duplicate/remove handlers removed when actions column was dropped

  const handleDraftItem = (itemId: string) => {
    if (!itemId) {
      setDraft((prev) => ({ ...prev, itemId: undefined, sku: "", name: "" }));
      return;
    }
    const item = inventoryById[itemId];
    if (item) {
      setDraft((prev) => ({
        ...prev,
        itemId: item.id,
        sku: item.code ?? prev.sku,
        name: item.nameEn || item.nameAm,
      }));
    } else {
      setDraft((prev) => ({ ...prev, itemId, sku: prev.sku, name: prev.name }));
    }
  };

  const submitDraft = async () => {
    setFormError(null);
    if (!draft.date) {
      setFormError("Date is required");
      return;
    }
    if (!draft.name.trim()) {
      setFormError("Item name is required");
      return;
    }
    if ((draft.qtyIn ?? 0) <= 0 && (draft.qtyOut ?? 0) <= 0) {
      setFormError("Enter quantity in or out");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createInventoryMovement({
        itemId: draft.itemId ?? undefined,
        date: draft.date,
        type: draft.type,
        department: draft.department,
        reference: draft.reference || undefined,
        sku: draft.sku || undefined,
        name: draft.name,
        bin: draft.bin || undefined,
        qtyIn: draft.qtyIn > 0 ? draft.qtyIn : undefined,
        qtyOut: draft.qtyOut > 0 ? draft.qtyOut : undefined,
        status: draft.status,
      });
      setMovements((prev) => [normalizeMovement(created), ...prev]);
      setDraft(initialDraft());
      setShowForm(false);
    } catch (err: any) {
      setFormError(err?.message ?? "Failed to record movement");
    } finally {
      setSubmitting(false);
    }
  };

  const ledgerCsv = () => {
    const head = "Date,Type,Dept,Ref,SKU,Name,Bin,In,Out,Balance,Status";
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = filtered.map((r) =>
      [
        r.dateKey,
        r.type,
        r.department,
        r.reference,
        r.sku,
        r.name,
        r.bin,
        r.qtyIn,
        r.qtyOut,
        r.balanceComputed,
        r.status,
      ]
        .map(esc)
        .join(","),
    );
    downloadText([head, ...lines].join("\n"), `stock_movement_${today()}.csv`);
  };

  const ledgerPdf = () => {
    const head = ["Date", "Type", "Dept", "Ref", "SKU", "Name", "Bin", "In", "Out", "Balance", "Status"];
    const body = filtered.map((r) => [
      r.dateKey,
      r.type,
      r.department,
      r.reference,
      r.sku,
      r.name,
      r.bin,
      fmt(r.qtyIn),
      fmt(r.qtyOut),
      fmt(r.balanceComputed),
      r.status,
    ]);
    exportPDF("Stock Movement Ledger", head, body, "stock_movement.pdf");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Stock Monitoring &amp; Control</h1>
          <p className="mt-1 text-sm text-gray-500">Connected view of stock movements with live inventory linkage.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShowForm((prev) => !prev);
              setFormError(null);
            }}
            className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black"
          >
            {showForm ? "Close form" : "Add movement"}
          </button>
          <button
            onClick={loadAll}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Refresh data
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        {summaryCards.map((card) => (
          <div key={card.label} className="rounded-xl border bg-white px-4 py-3 shadow-sm">
            <div className="text-xs uppercase tracking-wide text-gray-500">{card.label}</div>
            <div className={`mt-1 text-2xl font-semibold ${card.tone ?? "text-gray-900"}`}>{card.value}</div>
            {card.helper && <div className="text-xs text-gray-500">{card.helper}</div>}
          </div>
        ))}
      </div>

      {showForm && (
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="mb-3 text-sm font-semibold text-gray-800">Record new movement</div>
          <div className="grid gap-3 md:grid-cols-4 lg:grid-cols-5">
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Type</span>
              <select
                value={draft.type}
                onChange={(e) => setDraft((prev) => ({ ...prev, type: e.target.value as MoveType }))}
                className="rounded border px-3 py-2 text-sm"
              >
                {MOVE_TYPES.map((opt) => (
                  <option key={opt}>{opt}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Department</span>
              <select
                value={draft.department}
                onChange={(e) => setDraft((prev) => ({ ...prev, department: e.target.value as Dept }))}
                className="rounded border px-3 py-2 text-sm"
              >
                {DEPARTMENTS.map((opt) => (
                  <option key={opt}>{opt}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Reference</span>
              <input
                value={draft.reference}
                onChange={(e) => setDraft((prev) => ({ ...prev, reference: e.target.value }))}
                placeholder="GRN / SIV / etc"
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Bin / Location</span>
              <input
                value={draft.bin}
                onChange={(e) => setDraft((prev) => ({ ...prev, bin: e.target.value }))}
                placeholder="A1"
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 md:col-span-2">
              <span>Inventory item</span>
              <select
                value={draft.itemId ?? ""}
                onChange={(e) => handleDraftItem(e.target.value)}
                className="rounded border px-3 py-2 text-sm"
              >
                <option value="">-- Not linked --</option>
                {inventoryItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code ? `${item.code} - ` : ""}{item.nameEn || item.nameAm}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 md:col-span-2">
              <span>Item name</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Bearing 6204"
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>SKU</span>
              <input
                value={draft.sku}
                onChange={(e) => setDraft((prev) => ({ ...prev, sku: e.target.value }))}
                placeholder="BRG-6204"
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Qty in</span>
              <input
                type="number"
                min={0}
                value={draft.qtyIn}
                onChange={(e) => setDraft((prev) => ({ ...prev, qtyIn: Number(e.target.value) }))}
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Qty out</span>
              <input
                type="number"
                min={0}
                value={draft.qtyOut}
                onChange={(e) => setDraft((prev) => ({ ...prev, qtyOut: Number(e.target.value) }))}
                className="rounded border px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              <span>Status</span>
              <select
                value={draft.status}
                onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value as PostStatus }))}
                className="rounded border px-3 py-2 text-sm"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt}>{opt}</option>
                ))}
              </select>
            </label>
          </div>
          {formError && <div className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600">{formError}</div>}
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              onClick={() => {
                setDraft(initialDraft());
                setShowForm(false);
                setFormError(null);
              }}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={submitDraft}
              disabled={submitting}
              className="rounded-lg bg-cyan-700 px-3 py-2 text-sm font-medium text-white hover:bg-cyan-800 disabled:opacity-60"
            >
              {submitting ? "Saving…" : "Record movement"}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ref / sku / name…"
          className="w-64 rounded-lg border px-3 py-2 text-sm"
        />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Type: Any</option>
          {MOVE_TYPES.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="rounded border px-2 py-2 text-sm bg-white"
        >
          <option value="">Dept: Any</option>
          {DEPARTMENTS.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white">
          <option value="">Status: Any</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded border px-2 py-2 text-sm bg-white" />
        <button
          onClick={clearFilters}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          Clear filters
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border">
            {(["ledger", "sku"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setView(mode)}
                className={`px-3 py-2 text-sm font-medium ${
                  view === mode ? "bg-cyan-700 text-white" : "bg-white text-gray-600 hover:bg-gray-100"
                }`}
              >
                {mode === "ledger" ? "Ledger" : "Item summary"}
              </button>
            ))}
          </div>
          {view === "ledger" ? (
            <>
              <button
                onClick={ledgerCsv}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Export CSV
              </button>
              <button
                onClick={ledgerPdf}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Export PDF
              </button>
            </>
          ) : (
            <button
              onClick={() => exportSkuCsv(aggregatedBySku)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Export CSV
            </button>
          )}
        </div>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</div>}
      {loading && <div className="text-sm text-gray-500">Loading movements…</div>}

      {view === "ledger" ? (
        <div className="rounded-xl border bg-white">
          <div className="max-h-[70vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-gray-100">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Type</th>
                  <th className="p-3 text-left">Dept</th>
                  <th className="p-3 text-left">Ref</th>
                  <th className="p-3 text-left">SKU</th>
                  <th className="p-3 text-left">Name</th>
                  <th className="p-3 text-left">Bin</th>
                  <th className="p-3 text-right">In</th>
                  <th className="p-3 text-right">Out</th>
                  <th className="p-3 text-right">Balance</th>
                  <th className="p-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {pager.paged.map((row) => (
                  <tr key={row.id} className="border-t hover:bg-gray-50">
                    <td className="p-3 whitespace-nowrap text-sm text-gray-700">{toDateKey(row.date)}</td>
                    <td className="p-3">
                      <select
                        value={row.type}
                        disabled={rowBusy[row.id]}
                        onChange={(e) => handleRowUpdate(row.id, { type: e.target.value })}
                        className="rounded border px-2 py-1 text-sm"
                      >
                        {MOVE_TYPES.map((opt) => (
                          <option key={opt}>{opt}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <select
                        value={row.department}
                        disabled={rowBusy[row.id]}
                        onChange={(e) => handleRowUpdate(row.id, { department: e.target.value })}
                        className="rounded border px-2 py-1 text-sm"
                      >
                        {DEPARTMENTS.map((opt) => (
                          <option key={opt}>{opt}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 text-sm text-gray-700">{row.reference}</td>
                    <td className="p-3 text-sm font-medium text-gray-900">{row.sku}</td>
                    <td className="p-3 text-sm text-gray-700">{row.name}</td>
                    <td className="p-3 text-sm text-gray-600">{row.bin || "—"}</td>
                    <td className="p-3 text-right font-medium text-emerald-700">{fmt(row.qtyIn)}</td>
                  <td className="p-3 text-right font-medium text-rose-700">{fmt(row.qtyOut)}</td>
                    <td className="p-3 text-right font-semibold text-gray-800">{fmt(row.balanceComputed)}</td>
                    <td className="p-3">
                      <select
                        value={row.status}
                        disabled={rowBusy[row.id]}
                        onChange={(e) => handleRowUpdate(row.id, { status: e.target.value })}
                        className="rounded border px-2 py-1 text-sm"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt}>{opt}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
                {pager.paged.length === 0 && (
                  <tr>
                    <td className="p-6 text-center text-gray-500" colSpan={12}>
                      No movement matches the current filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2 border-t bg-white p-3">
            <span className="text-sm text-gray-600">Rows</span>
            <select
              value={pager.size}
              onChange={(e) => {
                pager.setSize(Number(e.target.value));
                pager.setPage(1);
              }}
              className="rounded border px-2 py-1 text-sm"
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button
              disabled={pager.page === 1}
              onClick={() => pager.setPage(1)}
              className="rounded border px-2 py-1 text-sm disabled:opacity-50"
            >
              «
            </button>
            <button
              disabled={pager.page === 1}
              onClick={() => pager.setPage((p) => p - 1)}
              className="rounded border px-2 py-1 text-sm disabled:opacity-50"
            >
              ‹
            </button>
            <span className="text-sm text-gray-600">
              Page {pager.page} / {pager.count}
            </span>
            <button
              disabled={pager.page === pager.count}
              onClick={() => pager.setPage((p) => p + 1)}
              className="rounded border px-2 py-1 text-sm disabled:opacity-50"
            >
              ›
            </button>
            <button
              disabled={pager.page === pager.count}
              onClick={() => pager.setPage(pager.count)}
              className="rounded border px-2 py-1 text-sm disabled:opacity-50"
            >
              »
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border bg-white">
          <div className="max-h-[70vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-gray-100">
                <tr>
                  <th className="p-3 text-left">SKU</th>
                  <th className="p-3 text-left">Item</th>
                  <th className="p-3 text-left">Bins</th>
                  <th className="p-3 text-right">Inbound</th>
                  <th className="p-3 text-right">Outbound</th>
                  <th className="p-3 text-right">Net change</th>
                  <th className="p-3 text-right">Last balance</th>
                  <th className="p-3 text-right">On hand</th>
                  <th className="p-3 text-right">Projected</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Last movement</th>
                </tr>
              </thead>
              <tbody>
                {aggregatedBySku.map((entry) => (
                  <tr key={entry.sku} className="border-t hover:bg-gray-50">
                    <td className="p-3 font-medium text-gray-900">{entry.sku}</td>
                    <td className="p-3 text-gray-700">{entry.name}</td>
                    <td className="p-3 text-gray-600">{entry.bins.length ? entry.bins.join(", ") : "—"}</td>
                    <td className="p-3 text-right text-emerald-700">{fmt(entry.totalIn)}</td>
                    <td className="p-3 text-right text-rose-700">{fmt(entry.totalOut)}</td>
                    <td className={`p-3 text-right font-medium ${entry.netChange >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {fmt(entry.netChange)}
                    </td>
                    <td className="p-3 text-right text-gray-800">{fmt(entry.lastBalance)}</td>
                    <td className="p-3 text-right text-gray-600">
                      {entry.stock != null ? fmt(entry.stock) : "—"}
                    </td>
                    <td className={`p-3 text-right font-medium ${entry.projected != null && entry.projected < 0 ? "text-amber-600" : "text-gray-700"}`}>
                      {entry.projected != null ? fmt(entry.projected) : "—"}
                    </td>
                    <td className="p-3 text-gray-600">{entry.statusLabel}</td>
                    <td className="p-3 text-sm text-gray-500">{entry.lastDate}</td>
                  </tr>
                ))}
                {aggregatedBySku.length === 0 && (
                  <tr>
                    <td className="p-6 text-center text-gray-500" colSpan={11}>
                      No summary available for the current filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
