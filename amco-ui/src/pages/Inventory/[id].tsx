import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import InventoryItemForm, { toDto } from "../../components/InventoryItemForm";
import type { InventoryItemFormValues } from "../../components/InventoryItemForm";
import {
  getInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
  uploadInventoryImage,
  formatInventoryLocation,
  resolveInventoryImageUrl,
} from "../../lib/inventory";
import type { InventoryItem } from "../../lib/inventory";

export default function InventoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const inProcurement = location.pathname.startsWith("/procurement");
  const basePath = inProcurement ? "/procurement/items" : "/inventory/items";
  const heading = inProcurement ? "Procurement — Item Details" : "Inventory — View / Edit";

  const [item, setItem] = useState<InventoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    if (!id) return;
    setErr(null);
    setLoading(true);
    try {
      const data = await getInventoryItem(id);
      setItem(data);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load item");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function onSave(values: InventoryItemFormValues) {
    if (!id) return;
    setMsg(null);
    let imageUrl = values.imageUrl ?? null;
    if (values.imageFile) {
      const uploaded = await uploadInventoryImage(values.imageFile);
      imageUrl = uploaded.url;
    }
    const updated = await updateInventoryItem(id, toDto({ ...values, imageUrl }));
    setItem(updated);
    setMsg("Saved ✔");
  }

  async function onDelete() {
    if (!id) return;
    if (!confirm("Delete this item?")) return;
    await deleteInventoryItem(id);
    navigate(basePath);
  }

  if (loading) return <div className="min-h-screen w-full p-6">Loading…</div>;

  if (err)
    return (
      <div className="min-h-screen w-full p-6">
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">{err}</div>
        <Link to={basePath} className="mt-4 inline-block border rounded-xl px-4 py-2 text-sm hover:bg-gray-50">
          Back
        </Link>
      </div>
    );

  if (!item) return null;

  const locationLabel = formatInventoryLocation(item);
  const locationCode = item.locationEnum ? item.locationEnum.replace(/_/g, " ") : null;
  const imageSrc = resolveInventoryImageUrl(item.imageUrl);
  const formatMoney = (value: number | null) =>
    value == null ? "—" : value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const latest = item.latestPricing ?? null;
  const purchasePrice = item.lastPurchasePrice ?? null;

  return (
    <div className="min-h-screen w-full p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">{heading}</h1>
        <div className="flex gap-3">
          <Link to={basePath} className="border rounded-xl px-4 py-2 text-sm hover:bg-gray-50">
            Back
          </Link>
          
          <button
            onClick={onDelete}
            className="rounded-xl border border-red-300 text-red-700 px-4 py-2 text-sm hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Full-width card */}
      <section className="mb-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_240px]">
        <div className="rounded-2xl border bg-white p-5">
          <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">Location</div>
          <div className="mt-2 text-2xl font-semibold text-gray-900">
            {locationLabel ?? "Not set"}
          </div>
          {locationCode && (
            <div className="mt-1 text-xs uppercase tracking-wide text-gray-500">
              {locationCode}
            </div>
          )}
          {(item.isNew || item.status === "NEW") && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-700">
              New item
            </div>
          )}
          <dl className="mt-6 space-y-2 text-sm text-gray-600">
            <div>
              <dt className="font-medium text-gray-500 uppercase tracking-wide text-xs">Item Code</dt>
              <dd className="text-base text-gray-900">{item.code ?? "—"}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-500 uppercase tracking-wide text-xs">In Stock</dt>
              <dd className="text-base text-gray-900">{item.stock ?? "—"}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-500 uppercase tracking-wide text-xs">Minimum Qty</dt>
              <dd className="text-base text-gray-900">{item.minQty ?? "—"}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-500 uppercase tracking-wide text-xs">Recorded Purchase Price</dt>
              <dd className="text-base text-gray-900">{formatMoney(purchasePrice)}</dd>
            </div>
            <div className="pt-4 border-t border-gray-100">
              <dt className="font-medium text-gray-500 uppercase tracking-wide text-xs">Latest Estimated Price</dt>
              <dd className="text-base text-gray-900">
                {formatMoney(latest?.estimatedUnitPrice ?? null)}{" "}
                {latest?.estimatedFrom ? (
                  <span className="text-xs text-gray-500">({latest.estimatedFrom})</span>
                ) : null}
              </dd>
              {latest?.estimatedAt && (
                <div className="text-xs text-gray-500">
                  Updated {new Date(latest.estimatedAt).toLocaleString()}
                </div>
              )}
            </div>
          </dl>
        </div>
        <div className="flex items-center justify-center rounded-2xl border bg-white p-3">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={`${item.nameEn || item.nameAm} preview`}
              className="max-h-64 w-full rounded-xl object-cover ring-1 ring-gray-200"
            />
          ) : (
            <div className="flex h-48 w-full items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-400">
              No image uploaded
            </div>
          )}
        </div>
      </section>

      <section className="w-full bg-white border rounded-2xl p-5">
        {msg && <div className="mb-3 text-sm text-emerald-700">{msg}</div>}
        <InventoryItemForm initial={item} submitLabel="Save Changes" onSubmit={onSave} />
      </section>
    </div>
  );
}
