import { useState } from "react";
import type { InventoryItem, InventoryLocation } from "../lib/inventory";
import { INVENTORY_LOCATION_OPTIONS } from "../lib/inventory";

export type InventoryItemFormValues = {
  nameAm: string;
  nameEn: string;
  status?: string;
  isNew?: boolean;
  unitEn: string;
  unitAm: string;
  minQty: string | number | "";
  openingQty?: string | number | "";
  stock?: string | number | "";
  lastPurchasePrice?: string | number | "";
  location?: string;
  locationEnum?: InventoryLocation | "";
  notes?: string;
  imageUrl?: string | null;
  imageFile?: File | null;
};

export function toDto(v: InventoryItemFormValues): Partial<InventoryItem> {
  const num = (x: any) => (x === "" || x === undefined ? null : Number(x));
  const locationEnum = v.locationEnum ? v.locationEnum : null;
  const option = locationEnum
    ? INVENTORY_LOCATION_OPTIONS.find(o => o.value === locationEnum)
    : undefined;
  const locationLabel = v.location && v.location.trim() !== ""
    ? v.location.trim()
    : option?.label ?? locationEnum;

  return {
    nameAm: v.nameAm.trim(),
    nameEn: v.nameEn?.trim() || null,
    status: v.status?.trim() || null,
    isNew: !!v.isNew,
    unitEn: v.unitEn.trim(),
    unitAm: v.unitAm.trim(),
    minQty: num(v.minQty),
    openingQty: num(v.openingQty),
    stock: num(v.stock),
    lastPurchasePrice: num(v.lastPurchasePrice),
    location: locationLabel,
    locationEnum,
    notes: v.notes?.trim() || null,
    imageUrl: v.imageUrl ?? null,
  };
}

export default function InventoryItemForm(props: {
  initial?: Partial<InventoryItem>;
  onSubmit: (values: InventoryItemFormValues) => Promise<void> | void;
  submitLabel?: string;
}) {
  const { initial, onSubmit, submitLabel = "Save" } = props;
  const initialLocationEnum = (initial?.locationEnum ?? "") as InventoryLocation | "";
  const initialLocationOption = initialLocationEnum
    ? INVENTORY_LOCATION_OPTIONS.find(o => o.value === initialLocationEnum)
    : undefined;
  const initialLocationLabel = initial?.location ?? (initialLocationOption?.label ?? "");

  const [values, setValues] = useState<InventoryItemFormValues>({
    nameAm: initial?.nameAm ?? "",
    nameEn: initial?.nameEn ?? "",
    status: initial?.status ?? "",
    isNew: initial?.isNew ?? false,
    unitEn: initial?.unitEn ?? "pcs",
    unitAm: initial?.unitAm ?? "በቁጥር",
    minQty: initial?.minQty ?? "",
    openingQty: initial?.openingQty ?? "",
    stock: initial?.stock ?? "",
    lastPurchasePrice: initial?.lastPurchasePrice ?? "",
    location: initialLocationLabel,
    locationEnum: initialLocationEnum,
    notes: initial?.notes ?? "",
    imageUrl: initial?.imageUrl ?? null,
    imageFile: null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof InventoryItemFormValues>(k: K, v: InventoryItemFormValues[K]) {
    setValues(prev => ({ ...prev, [k]: v }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (err: any) {
      setError(err?.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">{error}</div>
      )}

      <div>
        <label className="block text-sm mb-1">Item (Amharic)</label>
        <input className="w-full rounded-lg border px-3 py-2"
               value={values.nameAm}
               onChange={e => set("nameAm", e.target.value)} required />
      </div>

      <div>
        <label className="block text-sm mb-1">Item (English)</label>
        <input className="w-full rounded-lg border px-3 py-2"
               value={values.nameEn}
               onChange={e => set("nameEn", e.target.value)} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div>
          <label className="block text-sm mb-1">Status</label>
          <select
            className="w-40 rounded-lg border px-3 py-2"
            value={values.status ?? ""}
            onChange={e => set("status", e.target.value)}
          >
            {["", "NEW", "ACTIVE", "INACTIVE"].map(status => (
              <option key={status || "none"} value={status}>{status || "Not set"}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={!!values.isNew}
            onChange={e => set("isNew", e.target.checked)}
            className="rounded border-gray-300"
          />
          Show “New item” tag
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-sm mb-1">Unit (en)</label>
          <select className="w-full rounded-lg border px-3 py-2"
                  value={values.unitEn}
                  onChange={e => set("unitEn", e.target.value)}>
            {["pcs","kg","pack","meter","liter","sack","dozen","bundle","sheet","box"].map(u =>
              <option key={u} value={u}>{u}</option>
            )}
          </select>
        </div>
        {/* <div>
          <label className="block text-sm mb-1">Unit (am)</label>
          <input className="w-full rounded-lg border px-3 py-2"
                 value={values.unitAm}
                 onChange={e => set("unitAm", e.target.value)} />
        </div> */}
        <div>
          <label className="block text-sm mb-1">Min Qty</label>
          <input type="number" min={0} className="w-full rounded-lg border px-3 py-2"
                 value={values.minQty}
                 onChange={e => set("minQty", e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-sm mb-1">Stock</label>
          <input type="number" min={0} className="w-full rounded-lg border px-3 py-2"
                 value={values.stock}
                 onChange={e => set("stock", e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
        {/* <div>
          <label className="block text-sm mb-1">Opening Qty</label>
          <input type="number" min={0} className="w-full rounded-lg border px-3 py-2"
                 value={values.openingQty}
                 onChange={e => set("openingQty", e.target.value === "" ? "" : Number(e.target.value))} />
        </div> */}
        <div>
          <label className="block text-sm mb-1">Purchased Price</label>
          <input
            type="number"
            min={0}
            step="0.01"
            className="w-full rounded-lg border px-3 py-2"
            value={values.lastPurchasePrice}
            onChange={e => set("lastPurchasePrice", e.target.value === "" ? "" : Number(e.target.value))}
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Location</label>
          <select
            className="w-full rounded-lg border px-3 py-2"
            value={values.locationEnum ?? ""}
            onChange={e => {
              const value = e.target.value as InventoryLocation | "";
              const option = INVENTORY_LOCATION_OPTIONS.find(o => o.value === value);
              setValues(prev => ({
                ...prev,
                locationEnum: value,
                location: option?.label ?? "",
              }));
            }}
          >
            <option value="">Select a location</option>
            {INVENTORY_LOCATION_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm mb-1">Item Image</label>
        <input
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={e => {
            const file = e.target.files?.[0] ?? null;
            setValues(prev => ({
              ...prev,
              imageFile: file,
              imageUrl: file ? null : prev.imageUrl ?? null,
            }));
          }}
        />
        <div className="mt-2 text-xs text-gray-600">
          {values.imageFile ? (
            <span>Selected: {values.imageFile.name}</span>
          ) : values.imageUrl ? (
            <a href={values.imageUrl} target="_blank" rel="noreferrer" className="text-[#357482] underline">
              View current image
            </a>
          ) : (
            <span>No file selected</span>
          )}
        </div>
      </div>

      <div>
        <label className="block text-sm mb-1">Notes</label>
        <input className="w-full rounded-lg border px-3 py-2"
               value={values.notes}
               onChange={e => set("notes", e.target.value)} />
      </div>

      <button type="submit"
              disabled={busy}
              className="rounded-2xl bg-gray-900 text-cyan-800 px-5 py-3 hover:bg-black disabled:opacity-60">
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
