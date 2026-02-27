import { useEffect, useMemo, useState } from "react";
import { listInventoryMovements, type InventoryMovementRecord } from "../../lib/inventory";

export default function StockRequests() {
  const [rows, setRows] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await listInventoryMovements({ type: "Issue", take: 400 });
      setRows(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load stock issues");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const fields = [
        row.reference ?? "",
        row.department ?? "",
        row.sku ?? "",
        row.name ?? "",
        row.itemId ?? "",
      ];
      return fields.some((field) => field.toLowerCase().includes(needle));
    });
  }, [rows, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by MR ref, SKU, department…"
          className="w-80 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          onClick={load}
          className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-60"
          disabled={loading}
        >
          Refresh
        </button>
        {loading && <span className="text-sm text-gray-500">Loading…</span>}
        {error && <span className="text-sm text-rose-600">{error}</span>}
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-4 py-3">Issue ID</th>
              <th className="px-4 py-3">MR Reference</th>
              <th className="px-4 py-3">Item Code</th>
              <th className="px-4 py-3">Item Name</th>
              <th className="px-4 py-3 text-right">Qty Issued</th>
              <th className="px-4 py-3">Department / Site</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No stock issue records found.
                </td>
              </tr>
            )}
            {filtered.map((row) => {
              const qty = row.qtyOut ?? row.qtyIn ?? 0;
              const formattedQty = Number.isFinite(qty) ? qty.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—";
              return (
                <tr key={row.id} className="border-t">
                  <td className="px-4 py-3 font-medium text-gray-900">{row.id}</td>
                  <td className="px-4 py-3 text-gray-700">{row.reference ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700">{row.sku ?? row.item?.code ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-800">{row.name}</td>
                  <td className="px-4 py-3 text-right text-gray-900">{formattedQty}</td>
                  <td className="px-4 py-3 text-gray-700">{row.department ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.date ? new Date(row.date).toLocaleString() : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
