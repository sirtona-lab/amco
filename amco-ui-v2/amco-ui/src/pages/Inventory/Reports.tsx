import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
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
const WARN = "#f97316";
const SUCCESS = "#10b981";

const addDays = (base: Date, amount: number) => {
  const next = new Date(base);
  next.setDate(next.getDate() + amount);
  return next;
};

const toISODate = (value: Date) => value.toISOString().slice(0, 10);
const todayIso = toISODate(new Date());

const coalescePrice = (item: InventoryItem) =>
  item.lastPurchasePrice ??
  item.latestPricing?.actualUnitPrice ??
  item.latestPricing?.estimatedUnitPrice ??
  0;

const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
  const escape = (value: string | number) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const text = [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))].join(
    "\n",
  );
  const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export default function InventoryReport() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [from, setFrom] = useState<string>(toISODate(addDays(new Date(), -30)));
  const [to, setTo] = useState<string>(todayIso);
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [inventory, rows] = await Promise.all([
        listInventory(),
        listInventoryMovements({
          from,
          to,
          take: 1000,
        }),
      ]);
      setItems(inventory);
      setMovements(rows);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load inventory reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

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
      if (typeFilter && row.type !== typeFilter) return false;
      return true;
    });
  }, [movements, departmentFilter, typeFilter]);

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

  const movementTotals = useMemo(() => {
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

  const byDaySeries = useMemo(() => {
    const map = new Map<
      string,
      { date: string; Issues: number; Receipts: number; Returns: number; Balance: number }
    >();
    filteredMovements.forEach((row) => {
      const date = row.date.slice(0, 10);
      const entry =
        map.get(date) ?? { date, Issues: 0, Receipts: 0, Returns: 0, Balance: row.balance ?? 0 };
      entry.Issues += row.qtyOut ?? 0;
      entry.Receipts += row.qtyIn ?? 0;
      if (row.type?.toLowerCase().includes("return")) entry.Returns += row.qtyIn ?? 0;
      entry.Balance = row.balance ?? entry.Balance;
      map.set(date, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredMovements]);

  const byDepartment = useMemo(() => {
    const map = new Map<string, number>();
    filteredMovements.forEach((row) => {
      const dept = row.department ?? "Unspecified";
      map.set(dept, (map.get(dept) ?? 0) + Math.abs((row.qtyOut ?? 0) - (row.qtyIn ?? 0)));
    });
    return Array.from(map.entries()).map(([department, value]) => ({ department, value }));
  }, [filteredMovements]);

  const locationValue = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      const key =
        formatInventoryLocation(item) ??
        item.locationEnum ??
        item.location ??
        "Unspecified location";
      const value = map.get(key) ?? 0;
      map.set(key, value + (item.stock ?? 0) * coalescePrice(item));
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [items]);

  const exportMovementsCsv = () => {
    const headers = ["Date", "Type", "Department", "Name", "Qty In", "Qty Out", "Reference", "Status"];
    const rows = filteredMovements.map((row) => [
      row.date.slice(0, 10),
      row.type ?? "",
      row.department ?? "",
      row.name,
      (row.qtyIn ?? 0).toFixed(2),
      (row.qtyOut ?? 0).toFixed(2),
      row.reference ?? "",
      row.status ?? "",
    ]);
    downloadCsv(`inventory-movements-${from}-to-${to}.csv`, headers, rows);
  };

  const exportLowStockCsv = () => {
    const headers = ["Item Name", "Code", "Stock", "Min Qty", "Location"];
    const rows = lowStock.map((item) => [
      item.nameAm,
      item.code ?? "",
      item.stock ?? 0,
      item.minQty ?? 0,
      formatInventoryLocation(item) ?? item.location ?? "",
    ]);
    downloadCsv(`inventory-low-stock-${toISODate(new Date())}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory Reports</h1>
          <p className="text-sm text-slate-500">
            Understand how stock levels and movements change over time. Use filters to focus on a
            specific period, department, or movement type.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={exportMovementsCsv}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Export Movements CSV
          </button>
          <button
            onClick={exportLowStockCsv}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Export Low Stock CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <FilterGroup label="From">
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          />
        </FilterGroup>
        <FilterGroup label="To">
          <input
            type="date"
            value={to}
            min={from}
            max={todayIso}
            onChange={(e) => setTo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          />
        </FilterGroup>
        <FilterGroup label="Department">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </FilterGroup>
        <FilterGroup label="Movement type">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
          >
            <option value="">All</option>
            {movementTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </FilterGroup>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          Loading inventory reports…
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <SummaryCard title="Records in range" value={movementTotals.count} />
            <SummaryCard title="Total receipts (qty)" value={movementTotals.receipts.toFixed(1)} tone="success" />
            <SummaryCard title="Total issues (qty)" value={movementTotals.issues.toFixed(1)} tone="warn" />
            <SummaryCard title="Inventory value (ETB)" value={inventoryValue.toFixed(2)} highlight />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Daily movement trend">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={byDaySeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="Receipts" stroke={SUCCESS} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="Issues" stroke={WARN} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="Returns" stroke={ACCENT} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Movements by department">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDepartment}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="department" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="value" fill={TEAL} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Stock value by location">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={locationValue} dataKey="value" nameKey="name" outerRadius={100}>
                      {locationValue.map((_, idx) => (
                        <Cell key={idx} fill={idx % 2 === 0 ? TEAL : ACCENT} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Low stock items">
              <div className="max-h-[320px] overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-left">Item</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Min Qty</th>
                      <th className="px-4 py-3 text-left">Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStock.map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{item.nameAm}</div>
                          <div className="text-xs text-slate-500">{item.code ?? "—"}</div>
                        </td>
                        <td className="px-4 py-3 text-right">{item.stock ?? 0}</td>
                        <td className="px-4 py-3 text-right">{item.minQty ?? 0}</td>
                        <td className="px-4 py-3">
                          {formatInventoryLocation(item) ?? item.location ?? "—"}
                        </td>
                      </tr>
                    ))}
                    {!lowStock.length && (
                      <tr>
                        <td className="px-4 py-6 text-center text-slate-500" colSpan={4}>
                          No items are currently below their minimum quantity.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-700">Movement ledger</h2>
              <span className="text-xs text-slate-500">
                Showing {filteredMovements.length} of {movements.length} movements
              </span>
            </header>
            <div className="max-h-[55vh] overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Department</th>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-right">Qty In</th>
                    <th className="px-4 py-3 text-right">Qty Out</th>
                    <th className="px-4 py-3 text-left">Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMovements.map((row) => (
                    <tr key={row.id} className="border-b last:border-b-0">
                      <td className="px-4 py-3">{row.date.slice(0, 10)}</td>
                      <td className="px-4 py-3">{row.type}</td>
                      <td className="px-4 py-3">{row.department ?? "—"}</td>
                      <td className="px-4 py-3">{row.name}</td>
                      <td className="px-4 py-3 text-right">{(row.qtyIn ?? 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right">{(row.qtyOut ?? 0).toLocaleString()}</td>
                      <td className="px-4 py-3">{row.reference ?? "—"}</td>
                    </tr>
                  ))}
                  {!filteredMovements.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500" colSpan={7}>
                        No movements found for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-slate-500">
      <span className="font-medium text-slate-600">{label}</span>
      {children}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  highlight,
  tone,
}: {
  title: string;
  value: string | number;
  highlight?: boolean;
  tone?: "warn" | "success";
}) {
  const toneClass = highlight
    ? "text-cyan-700"
    : tone === "warn"
    ? "text-amber-600"
    : tone === "success"
    ? "text-emerald-600"
    : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-1 text-xl font-semibold ${toneClass}`}>
        {typeof value === "number" ? value : value}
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
