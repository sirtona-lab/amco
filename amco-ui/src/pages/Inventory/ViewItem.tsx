import { Link, useLocation } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { listInventory, formatInventoryLocation, resolveInventoryImageUrl } from "../../lib/inventory";
import type { InventoryItem } from "../../lib/inventory";

export default function InventoryListPage() {
  const location = useLocation();
  const inProcurement = location.pathname.startsWith("/procurement");
  const basePath = inProcurement ? "/procurement/items" : "/inventory/items";
  const heading = inProcurement ? "Procurement — Items" : "Inventory — Items";

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [q, setQ] = useState("");                // search: code + names
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Load all once (no server-side search)
  async function load() {
    setErr(null);
    setLoading(true);
    try {
      const data = await listInventory();
      setItems(data ?? []);
      setPage(1);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);

  // Filter by code OR name (client-side)
  const filtered = useMemo(() => {
    const needle = q.trim();
    if (!needle) return items;

    const latin = needle.toLowerCase();
    return items.filter((it) => {
      const code = (it.code ?? "").toLowerCase();
      const en   = (it.nameEn ?? "").toLowerCase();
      const am   = it.nameAm ?? "";
      // For Amharic we try both direct includes and a lowercase fallback
      return (
        code.includes(latin) ||
        en.includes(latin) ||
        am.includes(needle) ||
        am.toLowerCase().includes(latin)
      );
    });
  }, [items, q]);

  // Paginate filtered results
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const clampedPage = Math.min(page, pages);
  const start = total === 0 ? 0 : (clampedPage - 1) * pageSize + 1;
  const end = Math.min(clampedPage * pageSize, total);
  const pageItems = useMemo(
    () => filtered.slice((clampedPage - 1) * pageSize, (clampedPage - 1) * pageSize + pageSize),
    [filtered, clampedPage, pageSize]
  );

  // Fixed columns: header & rows align perfectly
  const gridCols =
    "[grid-template-columns:5rem_12rem_minmax(20rem,1fr)_8rem_8rem_8rem_14rem]";

  return (
    <div className="min-h-screen w-full p-6">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">{heading}</h1>
        <div className="flex gap-3">
          <input
            className="w-72 rounded-xl border px-3 py-2"
            placeholder="Search by item code or name…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
          />
          <button
            onClick={() => { setQ(""); setPage(1); }}
            className="rounded-xl border px-4 py-2 hover:bg-gray-50"
          >
            Clear
          </button>
          <Link
            to={`${basePath}/add`}
            className="rounded-2xl px-5 py-3 font-semibold hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
            style={{
              backgroundColor: loading ? "#e5e7eb" : "#0f172a",
              color: loading ? "#475569" : "#ffffff",
            }}
          >
            + Add Item
          </Link>
        </div>
      </div>

      {/* Table */}
      <section className="w-full bg-white border rounded-2xl p-5">
        {err && <div className="mb-3 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">{err}</div>}

        {/* Header row */}
        <div className={`grid items-center px-4 text-sm text-gray-600 gap-4 ${gridCols}`}>
          <div className="whitespace-nowrap">Image</div>
          <div className="whitespace-nowrap">Item Code</div>
          <div className="whitespace-nowrap">Item (Amharic / English)</div>
          <div className="whitespace-nowrap">Unit</div>
          <div className="whitespace-nowrap">Min Qty</div>
          <div className="whitespace-nowrap">In Stock</div>
          <div className="whitespace-nowrap">Location</div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="p-6 text-gray-500">Loading…</div>
        ) : pageItems.length === 0 ? (
          <div className="p-6 text-gray-500">No items found.</div>
        ) : (
          <div className="mt-2 divide-y rounded-xl border">
            {pageItems.map((it) => {
              const low = it.stock != null && it.minQty != null && it.stock < it.minQty;
              const preview = resolveInventoryImageUrl(it.imageUrl);
              const locationLabel = formatInventoryLocation(it);
              const locationCode = it.locationEnum ? it.locationEnum.replace(/_/g, " ") : null;
              const isNew = it.isNew || it.status === "NEW";

              return (
                <Link
                  key={it.id}
                  to={`${basePath}/${it.id}`}
                  className={`grid items-center gap-4 px-4 py-3 transition hover:bg-gray-50 ${gridCols}`}
                >
                  <div className="flex items-center justify-center">
                    {preview ? (
                      <img
                        src={preview}
                        alt={`${it.nameEn || it.nameAm} preview`}
                        className="h-12 w-12 rounded-lg object-cover ring-1 ring-gray-200"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50 text-[10px] uppercase tracking-wide text-gray-400">
                        No Image
                      </div>
                    )}
                  </div>

                  <div className="font-mono text-sm truncate">{it.code ?? "—"}</div>

                  <div className="min-w-0">
                    {(() => {
                      const nameEn = it.nameEn?.trim() || null;
                      const nameAm = it.nameAm?.trim() || null;
                      const primary = nameEn ?? nameAm ?? "—";
                      const secondary = nameEn && nameAm ? nameAm : null;
                      return (
                        <>
                          <div className="flex items-center gap-2">
                            <div className="truncate text-base font-semibold text-gray-900">{primary}</div>
                            {isNew && (
                              <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                                New item
                              </span>
                            )}
                          </div>
                          {secondary && (
                            <div className="truncate text-xs text-gray-500">{secondary}</div>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="whitespace-nowrap">
                    <div className="text-sm">{it.unitEn}</div>
                    <div className="text-[11px] text-gray-500">{it.unitAm}</div>
                  </div>

                  <div className="whitespace-nowrap">{it.minQty ?? "—"}</div>

                  <div className={`whitespace-nowrap ${low ? "text-rose-600 font-semibold" : ""}`}>
                    {it.stock ?? "—"}
                    {low && (
                      <span className="ml-2 rounded-full bg-rose-50 text-rose-700 text-[11px] px-2 py-0.5 border border-rose-200">
                        Low
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    {locationLabel || locationCode ? (
                      <div className="text-sm text-gray-900">
                        {locationLabel ?? "—"}
                        {locationCode && (
                          <div className="text-[11px] uppercase tracking-wide text-gray-500">
                            {locationCode}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm text-gray-400">Not set</div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && (
          <div className="mt-4 flex flex-col sm:flex-row items-start gap-3">
            <div className="text-sm text-gray-600">
              Showing <span className="font-medium">{start}</span>–<span className="font-medium">{end}</span> of{" "}
              <span className="font-medium">{total}</span>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600">Rows:</label>
              <select
                className="rounded-md border px-2 py-1 text-sm"
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              >
                {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>

              <button
                className="rounded-md border px-3 py-1 text-sm disabled:opacity-50"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={clampedPage <= 1}
              >
                Prev
              </button>

              <div className="text-sm tabular-nums">
                Page <span className="font-medium">{clampedPage}</span> / {pages}
              </div>

              <button
                className="rounded-md border px-3 py-1 text-sm disabled:opacity-50"
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={clampedPage >= pages}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
