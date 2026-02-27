import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  listInventory,
  listInventoryMovements,
  type InventoryItem,
  type InventoryMovementRecord,
  formatInventoryLocation,
} from "../../lib/inventory";

const TEAL = "#357482";
const ACCENT = "#60a5fa";
const WARN = "#f59e0b";
const SUCCESS = "#10b981";

const addDays = (base: Date, amount: number) => {
  const next = new Date(base);
  next.setDate(next.getDate() + amount);
  return next;
};

const toISODate = (value: Date) => value.toISOString().slice(0, 10);
const todayIso = toISODate(new Date());

const coalescePrice = (item: InventoryItem): number => {
  return (
    item.lastPurchasePrice ??
    item.latestPricing?.actualUnitPrice ??
    item.latestPricing?.estimatedUnitPrice ??
    0
  );
};

const formatCurrency = (value: number) =>
  value.toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InventoryDashboard() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rangeDays, setRangeDays] = useState<number>(60);
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>("");

  const load = async (range: number) => {
    setLoading(true);
    setError(null);
    try {
      const [inventory, recentMovements] = await Promise.all([
        listInventory(),
        listInventoryMovements({
          from: toISODate(addDays(new Date(), -range)),
          to: todayIso,
          take: 500,
        }),
      ]);
      setItems(inventory);
      setMovements(recentMovements);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load inventory data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(rangeDays);
  }, [rangeDays]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    movements.forEach((row) => {
      if (row.department) set.add(row.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [movements]);

  const movementTypes = useMemo(() => {
    const set = new Set<string>();
    movements.forEach((row) => {
      if (row.type) set.add(row.type);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [movements]);

  const filteredMovements = useMemo(() => {
    return movements.filter((row) => {
      if (departmentFilter && (row.department ?? "") !== departmentFilter) return false;
      if (movementTypeFilter && row.type !== movementTypeFilter) return false;
      return true;
    });
  }, [movements, departmentFilter, movementTypeFilter]);

  const lowStock = useMemo(
    () =>
      items.filter(
        (item) =>
          item.minQty != null &&
          item.minQty >= 0 &&
          (item.stock ?? 0) <= item.minQty &&
          (item.stock ?? 0) !== null,
      ),
    [items],
  );

  const inventoryValue = useMemo(
    () =>
      items.reduce((sum, item) => {
        const stock = item.stock ?? 0;
        return sum + stock * coalescePrice(item);
      }, 0),
    [items],
  );

  const movementStats = useMemo(() => {
    let issues = 0;
    let receipts = 0;
    let returns = 0;
    filteredMovements.forEach((row) => {
      const qtyIn = row.qtyIn ?? 0;
      const qtyOut = row.qtyOut ?? 0;
      if (qtyIn > 0) receipts += qtyIn;
      if (qtyOut > 0) issues += qtyOut;
      if (row.type?.toLowerCase().includes("return")) returns += qtyIn + qtyOut;
    });
    return { issues, receipts, returns, count: filteredMovements.length };
  }, [filteredMovements]);

  const trendSeries = useMemo(() => {
    const map = new Map<
      string,
      { date: string; Receipts: number; Issues: number; Balance: number }
    >();
    filteredMovements.forEach((row) => {
      const date = row.date.slice(0, 10);
      const entry = map.get(date) ?? { date, Receipts: 0, Issues: 0, Balance: 0 };
      entry.Receipts += row.qtyIn ?? 0;
      entry.Issues += row.qtyOut ?? 0;
      entry.Balance = row.balance ?? entry.Balance;
      map.set(date, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredMovements]);

  const locationDistribution = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      const key =
        formatInventoryLocation(item) ??
        item.locationEnum ??
        item.location ??
        "Unspecified location";
      const value = map.get(key) ?? 0;
      map.set(key, value + (item.stock ?? 0));
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }));
  }, [items]);

  const typeDistribution = useMemo(() => {
    const map = new Map<string, number>();
    filteredMovements.forEach((row) => {
      const key = row.type || "Unknown";
      const current = map.get(key) ?? 0;
      map.set(key, current + Math.abs((row.qtyOut ?? 0) - (row.qtyIn ?? 0)));
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredMovements]);

  const topItems = useMemo(() => {
    return [...items]
      .sort((a, b) => (b.stock ?? 0) - (a.stock ?? 0))
      .slice(0, 8)
      .map((item) => ({
        id: item.id,
        code: item.code ?? "—",
        name: item.nameAm,
        stock: item.stock ?? 0,
        minQty: item.minQty ?? null,
        value: (item.stock ?? 0) * coalescePrice(item),
      }));
  }, [items]);

  const recentMovements = useMemo(() => {
    return [...filteredMovements]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [filteredMovements]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live insights from inventory stock levels and recent movements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full bg-white px-2 py-1 text-xs text-slate-500">
            {[30, 60, 90].map((day) => (
              <button
                key={day}
                onClick={() => setRangeDays(day)}
                className={`rounded-full px-3 py-1 font-semibold ${
                  rangeDays === day ? "bg-cyan-100 text-[#357482]" : ""
                }`}
              >
                Last {day} days
              </button>
            ))}
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          <select
            value={movementTypeFilter}
            onChange={(e) => setMovementTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All movement types</option>
            {movementTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          Loading inventory analytics…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <KPI title="Total SKUs" value={items.length} />
            <KPI title="Inventory value (ETB)" value={formatCurrency(inventoryValue)} tone="money" />
            <KPI title="Low stock items" value={lowStock.length} tone={lowStock.length ? "warn" : undefined} />
            <KPI title="Movements in range" value={movementStats.count} />
            <KPI
              title="Receipts vs issues (qty)"
              value={`${movementStats.receipts.toFixed(0)} / ${movementStats.issues.toFixed(0)}`}
            />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="Movement trend">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendSeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="Receipts" stackId="1" stroke={SUCCESS} fill={`${SUCCESS}33`} />
                    <Area type="monotone" dataKey="Issues" stackId="1" stroke={WARN} fill={`${WARN}33`} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Movement by type">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={typeDistribution} dataKey="value" nameKey="name" outerRadius={90}>
                      {typeDistribution.map((_, idx) => (
                        <Cell key={idx} fill={idx % 2 === 0 ? TEAL : ACCENT} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Stock by location">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={locationDistribution}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Top stocked items">
              <div className="max-h-[280px] overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-left">Item</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Min Qty</th>
                      <th className="px-4 py-3 text-right">Value (ETB)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topItems.map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{item.name}</div>
                          <div className="text-xs text-slate-500">{item.code}</div>
                        </td>
                        <td className="px-4 py-3 text-right">{item.stock}</td>
                        <td className="px-4 py-3 text-right">{item.minQty ?? "—"}</td>
                        <td className="px-4 py-3 text-right">{formatCurrency(item.value)}</td>
                      </tr>
                    ))}
                    {!topItems.length && (
                      <tr>
                        <td className="px-4 py-6 text-center text-slate-500" colSpan={4}>
                          No inventory items recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Recent movements">
              <div className="max-h-[280px] overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-4 py-3 text-left">Type</th>
                      <th className="px-4 py-3 text-left">Item</th>
                      <th className="px-4 py-3 text-right">Qty In</th>
                      <th className="px-4 py-3 text-right">Qty Out</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentMovements.map((row) => (
                      <tr key={row.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3">{row.date.slice(0, 10)}</td>
                        <td className="px-4 py-3">{row.type}</td>
                        <td className="px-4 py-3">{row.name}</td>
                        <td className="px-4 py-3 text-right">{(row.qtyIn ?? 0).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{(row.qtyOut ?? 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    {!recentMovements.length && (
                      <tr>
                        <td className="px-4 py-6 text-center text-slate-500" colSpan={5}>
                          No recent movements recorded for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

function KPI({
  title,
  value,
  tone,
}: {
  title: string;
  value: string | number;
  tone?: "warn" | "money";
}) {
  const toneClass =
    tone === "warn" ? "text-amber-600" : tone === "money" ? "text-cyan-700" : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-1 text-2xl font-semibold ${toneClass}`}>
        {typeof value === "number" ? value.toLocaleString("en-ET") : value}
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-2 text-sm font-semibold text-slate-700">{title}</div>
      {children}
    </div>
  );
}
