import { useEffect, useMemo, useState } from "react";
import { listInventoryMovements, type InventoryMovementRecord } from "../../lib/inventory";
import { listMaterialRequests, type MaterialRequest } from "../../lib/materialRequests";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import logoUrl from "../../assets/amco-logo.png";

export default function StockRequests() {
  const [rows, setRows] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [mrLookup, setMrLookup] = useState<Record<string, { loading: boolean; error?: string | null; data?: MaterialRequest | null }>>({});
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await listInventoryMovements({
        type: "Issue",
        from: from || undefined,
        to: to || undefined,
      });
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

  useEffect(() => {
    let cancelled = false;
    async function fetchLogo() {
      try {
        const res = await fetch(logoUrl);
        const blob = await res.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!cancelled) setLogoDataUrl(reader.result as string);
        };
        reader.readAsDataURL(blob);
      } catch {
        if (!cancelled) setLogoDataUrl(null);
      }
    }
    fetchLogo();
    return () => {
      cancelled = true;
    };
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
        row.id ?? "",
      ];
      return fields.some((field) => field.toLowerCase().includes(needle));
    });
  }, [rows, query]);

  async function loadMrByRef(refNo: string) {
    if (!refNo) return null;
    setMrLookup((prev) => ({ ...prev, [refNo]: { loading: true, error: null, data: prev[refNo]?.data } }));
    try {
      const all = await listMaterialRequests({ includeClosed: true });
      const match = all.find((mr) => mr.refNo === refNo) ?? null;
      setMrLookup((prev) => ({ ...prev, [refNo]: { loading: false, error: null, data: match } }));
      return match;
    } catch (err: any) {
      setMrLookup((prev) => ({ ...prev, [refNo]: { loading: false, error: err?.message ?? "Failed to load MR" } }));
      return null;
    }
  }

  const toggleExpand = async (row: InventoryMovementRecord) => {
    if (expandedId === row.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(row.id);
    const ref = row.reference;
    if (ref && !mrLookup[ref]?.data && !mrLookup[ref]?.loading) {
      await loadMrByRef(ref);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by MR ref, SKU, department…"
          className="w-80 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          title="From date"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          title="To date"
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
                <tr
                  key={row.id}
                  className={`border-t ${expandedId === row.id ? "bg-gray-50" : ""}`}
                  onClick={() => toggleExpand(row)}
                >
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

      {expandedId && (
        <ExpandedRow
          row={rows.find((r) => r.id === expandedId)!}
          mrState={mrLookup}
          onLoadMr={loadMrByRef}
          logoDataUrl={logoDataUrl}
        />
      )}
    </div>
  );
}

function ExpandedRow({
  row,
  mrState,
  onLoadMr,
  logoDataUrl,
}: {
  row: InventoryMovementRecord;
  mrState: Record<string, { loading: boolean; error?: string | null; data?: MaterialRequest | null }>;
  onLoadMr: (refNo: string) => Promise<MaterialRequest | null>;
  logoDataUrl: string | null;
}) {
  const ref = row.reference ?? "";
  const mrInfo = ref ? mrState[ref] : undefined;
  const mr = mrInfo?.data ?? null;
  const sivNo = mr?.sivNo;
  const sivIssuedAt = mr?.sivIssuedAt;
  const sivIssuedBy = mr?.sivIssuedBy;

  const drawLogo = (doc: jsPDF, x: number, y: number) => {
    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, "PNG", x, y, 80, 80);
        return;
      } catch {
        /* fall through */
      }
    }
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("AMCO INTERIOR & FURNITURE", x, y + 20);
  };

  const downloadSiv = () => {
    const docNumber = sivNo || row.reference || mr?.refNo || "SIV";
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const centerX = pageWidth / 2;
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Stock Issue Voucher (SIV)", centerX, 50, { align: "center" });
    drawLogo(doc, centerX - 40, 70);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    const headerLines = [
      `SIV No: ${docNumber}`,
      `Material Request: ${mr?.refNo ?? ref ?? "—"}`,
      `Site/Dept: ${row.department ?? mr?.site ?? "—"}`,
      `Issued: ${sivIssuedAt ? new Date(sivIssuedAt).toLocaleString() : new Date().toLocaleString()}`,
      (sivIssuedBy || row.department || mr?.site) ? `Issued by: ${sivIssuedBy ?? row.department ?? mr?.site ?? "Inventory"}` : null,
      `From: `,
      `To: `,
    ].filter(Boolean) as string[];
    const headerStartY = 170;
    headerLines.forEach((line, idx) => doc.text(line, 40, headerStartY + idx * 14));

    const preferEnglishName = (itemName: string) => {
      const english = row.item?.nameEn?.trim();
      if (english) return english;
      return itemName;
    };

    const items = mr?.items?.length
      ? mr.items.map((item) => ({
          ...item,
          name: preferEnglishName(item.name),
        }))
      : [
          {
            id: row.id,
            name: row.item?.nameEn?.trim() || row.name,
            quantity: row.qtyOut ?? row.qtyIn ?? 0,
            unit: mr?.items?.[0]?.unit ?? "-",
            note: null,
          },
        ];
    const startY = 170 + headerLines.length * 14 + 12;
    const qtyTotal = items.reduce((sum, item) => {
      const num = Number(item.quantity) || 0;
      return sum + num;
    }, 0);
    const unitPrice: number | null = 0; // price not tracked on MR items; keep as placeholder
    const priceTotal =
      unitPrice != null
        ? items.reduce((sum, item) => {
            const num = Number(item.quantity) || 0;
            return sum + num * unitPrice;
          }, 0)
        : 0;
    const qtyTotalLabel = qtyTotal.toLocaleString(undefined, { maximumFractionDigits: 2 });
    const priceTotalLabel = priceTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    autoTable(doc, {
      startY,
      head: [["Item", "Unit", "Qty", "Unit Price", "Total Price", "Notes"]],
      body: items.map((item) => {
        const qty = Number(item.quantity ?? 0);
        const qtyLabel = Number.isFinite(qty) ? qty.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—";
        return [
          item.name,
          (item as any).unit ?? "-",
          qtyLabel,
          unitPrice != null ? unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—",
          unitPrice != null ? (qty * unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—",
          (item as any).note ?? "",
        ];
      }),
      foot: [
        [
          "Totals",
          "",
          qtyTotalLabel,
          unitPrice != null ? unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—",
          priceTotalLabel,
          "",
        ],
      ],
      styles: { fontSize: 10, cellPadding: 4 },
      headStyles: { fillColor: [53, 116, 130], textColor: 255 },
      footStyles: { fillColor: [240, 240, 240], fontStyle: "bold", fontSize: 12, textColor: [0, 0, 0] },
    });
    doc.save(`SIV-${docNumber}.pdf`);
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b bg-gray-50 px-4 py-3 text-sm">
        <div className="font-semibold text-gray-800">Issue detail</div>
        <div className="text-gray-600">Issue ID: {row.id}</div>
        <div className="text-gray-600">MR: {ref || "—"}</div>
        <div className="text-gray-600">Qty: {row.qtyOut ?? row.qtyIn ?? "—"}</div>
        {mrInfo?.loading && <div className="text-gray-500">Loading MR…</div>}
        {mrInfo?.error && <div className="text-rose-600">MR load failed: {mrInfo.error}</div>}
        {!mrInfo && ref && (
          <button
            onClick={() => onLoadMr(ref)}
            className="rounded-lg border px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
          >
            Load MR detail
          </button>
        )}
        <button
          onClick={downloadSiv}
          className="rounded-lg border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          Download SIV
        </button>
      </div>
      {mr && (
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div className="space-y-2 text-sm">
            <div className="font-semibold text-gray-800">MR Summary</div>
            <div className="text-gray-700">
              <span className="text-gray-500">Ref:</span> {mr.refNo}
            </div>
            <div className="text-gray-700">
              <span className="text-gray-500">Site:</span> {mr.site}
            </div>
            <div className="text-gray-700">
              <span className="text-gray-500">Requester:</span> {mr.requester}
            </div>
            <div className="text-gray-700">
              <span className="text-gray-500">Status:</span> {mr.stage}
            </div>
            <div className="text-gray-700">
              <span className="text-gray-500">SIV:</span> {sivNo || "Pending"}
              <button
                onClick={downloadSiv}
                className="ml-2 inline-flex items-center rounded border border-gray-300 px-2 py-1 text-[11px] text-gray-700 hover:bg-gray-50"
              >
                Download
              </button>
            </div>
            <div className="text-gray-700">
              <span className="text-gray-500">Created:</span>{" "}
              {new Date(mr.createdAt).toLocaleString()}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="font-semibold text-gray-800">Items</div>
            <div className="overflow-hidden rounded-lg border">
              <table className="min-w-full text-xs">
                <thead className="bg-white text-gray-600">
                  <tr>
                    <th className="px-2 py-1 text-left">Item</th>
                    <th className="px-2 py-1 text-right">Qty</th>
                    <th className="px-2 py-1 text-left">Unit</th>
                    <th className="px-2 py-1 text-left">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {mr.items.map((item) => (
                    <tr key={item.id} className="border-t">
                      <td className="px-2 py-1">{item.name}</td>
                      <td className="px-2 py-1 text-right">{item.quantity}</td>
                      <td className="px-2 py-1">{item.unit}</td>
                      <td className="px-2 py-1 text-gray-500">{item.note ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="font-semibold text-gray-800 mb-2 text-sm">MR History</div>
            <div className="overflow-hidden rounded-lg border">
              <table className="min-w-full text-xs">
                <thead className="bg-white text-gray-600">
                  <tr>
                    <th className="px-2 py-1 text-left">Role</th>
                    <th className="px-2 py-1 text-left">Action</th>
                    <th className="px-2 py-1 text-left">Stage</th>
                    <th className="px-2 py-1 text-left">When</th>
                    <th className="px-2 py-1 text-left">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {mr.approvals.map((appr) => (
                    <tr key={appr.id} className="border-t">
                      <td className="px-2 py-1">{appr.role}</td>
                      <td className="px-2 py-1">{appr.action}</td>
                      <td className="px-2 py-1">
                        {appr.fromStage ? `${appr.fromStage} → ${appr.toStage}` : appr.toStage}
                      </td>
                      <td className="px-2 py-1 text-gray-600">
                        {new Date(appr.createdAt).toLocaleString()}
                      </td>
                      <td className="px-2 py-1 text-gray-500">{appr.comment ?? ""}</td>
                    </tr>
                  ))}
                  {!mr.approvals.length && (
                    <tr>
                      <td colSpan={5} className="px-2 py-2 text-center text-gray-500">
                        No history yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
