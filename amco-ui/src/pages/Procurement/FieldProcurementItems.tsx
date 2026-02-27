import { useEffect, useMemo, useState } from "react";
import { API_BASE } from "../../lib/config";
import { authFetch } from "../../lib/http";
import type { PRStage } from "../../lib/prs";

type PrLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  note: string | null;
  prId: string;
  prRef: string;
  site?: string | null;
};

type PR = {
  id: string;
  refNo: string;
  stage: PRStage;
  site?: string | null;
  lines: PrLine[];
};

type AggregatedItem = {
  key: string;
  itemType: string;
  unit: string;
  totalQty: number;
  totalActual: number;
  lines: Array<{
    prId: string;
    prRef: string;
    site?: string | null;
    quantity: number;
    actualTotalPrice: number | null;
  }>;
};

const API = API_BASE;

export default function FieldProcurementItems() {
  const [items, setItems] = useState<AggregatedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${API}/prs`);
      if (!res.ok) throw new Error(await res.text());
      const data: PR[] = await res.json();
      const inField = data.filter((pr) => pr.stage === "FieldProcurement");

      const agg = new Map<string, AggregatedItem>();
      inField.forEach((pr) => {
        pr.lines.forEach((line) => {
          const key = `${line.itemType}__${line.unit}`;
          const existing = agg.get(key) ?? {
            key,
            itemType: line.itemType,
            unit: line.unit,
            totalQty: 0,
            totalActual: 0,
            lines: [],
          };
          const quantityRaw = Number(line.quantity);
          const quantity = Number.isFinite(quantityRaw) ? quantityRaw : 0;
          existing.totalQty += quantity;
          const actual = line.actualTotalPrice != null ? Number(line.actualTotalPrice) : null;
          existing.totalActual += actual != null ? actual : 0;
          existing.lines.push({
            prId: pr.id,
            prRef: pr.refNo,
            site: pr.site,
            quantity,
            actualTotalPrice: actual,
          });
          agg.set(key, existing);
        });
      });

      const list = Array.from(agg.values()).sort((a, b) => b.totalQty - a.totalQty);
      setItems(list);
      setExpanded(null);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load items");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const term = search.trim().toLowerCase();
    return items.filter((item) => item.itemType.toLowerCase().includes(term));
  }, [items, search]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Item Tracker</h1>
          <p className="mt-1 text-sm text-gray-500">
            Aggregated view of items awaiting action in Field Procurement, grouped across purchase requisitions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item name…"
            className="w-64 rounded-lg border px-3 py-2 text-sm"
          />
          <button
            onClick={load}
            className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading && <div className="mb-4 text-sm text-gray-500">Loading items…</div>}
      {error && <div className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</div>}
      {!loading && !error && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-gray-500">
          No items found.
        </div>
      )}

      <div className="grid gap-4">
        {filtered.map((item) => (
          <div key={item.key} className="rounded-2xl border bg-white shadow-sm">
            <button
              onClick={() => setExpanded((prev) => (prev === item.key ? null : item.key))}
              className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-gray-50"
            >
              <div>
                <div className="text-sm font-semibold text-gray-900">{item.itemType}</div>
                <div className="text-xs text-gray-500">
                  {item.totalQty.toLocaleString()} {item.unit}
                </div>
              </div>
              <div className="text-sm font-medium text-gray-700">
                {item.totalActual > 0
                  ? `${item.totalActual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`
                  : "Actuals pending"}
              </div>
            </button>

            {expanded === item.key && (
              <div className="border-t px-5 py-4">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-100 text-gray-600">
                    <tr>
                      <th className="px-3 py-2 text-left">PR Ref</th>
                      <th className="px-3 py-2 text-left">Site</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Actual T.Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {item.lines.map((line) => (
                      <tr key={`${item.key}-${line.prId}`}
                        className="hover:bg-gray-50">
                        <td className="px-3 py-2 text-indigo-600">
                          <a href={`/procurement/all-pr#${line.prId}`} className="hover:underline">
                            {line.prRef}
                          </a>
                        </td>
                        <td className="px-3 py-2 text-gray-700">{line.site || "-"}</td>
                        <td className="px-3 py-2 text-right">{line.quantity.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">
                          {line.actualTotalPrice != null
                            ? line.actualTotalPrice.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
