import { useCallback, useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logoUrl from "../../assets/amco-logo.png";
import { authFetch } from "../../lib/http";
import type { PRStage } from "../../lib/prs";

type Approval = {
  id: string;
  action: string;
  comment: string | null;
  createdAt?: string | null;
  fromStage?: PRStage | null;
  toStage?: PRStage | null;
  role?: string | null;
};

type PrLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number | string;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  note: string | null;
};

type PurchaseRequisition = {
  id: string;
  refNo: string;
  stage: PRStage;
  site?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
  sivNo?: string | null;
  sivIssuedAt?: string | null;
  sivIssuedBy?: string | null;
  grnNo?: string | null;
  grnIssuedAt?: string | null;
  grnIssuedBy?: string | null;
  approvals?: Approval[];
  lines: PrLine[];
};

type LineMeta = {
  vendorId?: string;
  vendor?: string;
  vendorBank?: string;
  vendorAccount?: string;
  receiptRef?: string;
  comment?: string;
  receiptUrl?: string;
  receiptFilename?: string;
};

type ReceivedLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  vendor?: string;
  vendorBank?: string;
  vendorAccount?: string;
  receiptRef?: string;
  receiptFilename?: string;
  receiptUrl?: string;
  comment?: string;
};

type ReceivedEntry = {
  id: string;
  refNo: string;
  stage: PRStage;
  site?: string | null;
  completedAt: string | null;
  sivNo?: string | null;
  sivIssuedAt?: string | null;
  sivIssuedBy?: string | null;
  grnNo?: string | null;
  grnIssuedAt?: string | null;
  grnIssuedBy?: string | null;
  lines: ReceivedLine[];
};

import { API_BASE } from "../../lib/config";
const API = API_BASE;
const COMPLETION_STAGES: ReadonlySet<PRStage> = new Set(["GRN_Inventory", "ApprovedDone"]);

const parseLineNote = (note: string | null): LineMeta => {
  if (!note) return {};
  try {
    const parsed = JSON.parse(note);
    if (parsed && typeof parsed === "object") {
      const meta: LineMeta = {};
      if (typeof parsed.vendorId === "string") meta.vendorId = parsed.vendorId;
      if (typeof parsed.vendor === "string") meta.vendor = parsed.vendor;
      if (typeof parsed.vendorBank === "string") meta.vendorBank = parsed.vendorBank;
      if (typeof parsed.vendorAccount === "string") meta.vendorAccount = parsed.vendorAccount;
      if (typeof parsed.receiptRef === "string") meta.receiptRef = parsed.receiptRef;
      if (typeof parsed.comment === "string") meta.comment = parsed.comment;
      if (typeof parsed.receiptUrl === "string") meta.receiptUrl = parsed.receiptUrl;
      if (typeof parsed.receiptFilename === "string") meta.receiptFilename = parsed.receiptFilename;
      return meta;
    }
  } catch (_err) {
    // ignore invalid JSON and fall back to plain text comment
  }
  return { comment: note };
};

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim()) {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  if (typeof value === "object" && value !== null) {
    const maybe = (value as any).toString?.();
    if (typeof maybe === "string") {
      const num = Number(maybe);
      return Number.isFinite(num) ? num : null;
    }
  }
  return null;
};

const formatCurrency = (value: number | null | undefined) => {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDateTime = (value: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
};

const resolveReceiptUrl = (raw?: string | null): string | undefined => {
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  const apiRoot = API.replace(/\/api\/?$/, "");
  return `${apiRoot}${normalized}`;
};

const deriveCompletedAt = (pr: PurchaseRequisition): string | null => {
  const approvals = pr.approvals ?? [];
  let candidate: string | null =
    approvals.reduce((acc, approval) => {
      if (!approval?.toStage) return acc;
      if (approval.toStage === "ApprovedDone" || approval.toStage === "GRN_Inventory") {
        return approval.createdAt ?? acc;
      }
      return acc;
    }, null as string | null) ?? null;

  if (!candidate) candidate = pr.updatedAt ?? pr.createdAt ?? null;
  return candidate;
};

export default function StockReceived() {
  const [entries, setEntries] = useState<ReceivedEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"" | "GRN_Inventory" | "ApprovedDone">("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${API}/prs`);
      if (!res.ok) throw new Error(await res.text());
      const data: PurchaseRequisition[] = await res.json();

      const nextEntries = data
        .filter((pr) => COMPLETION_STAGES.has(pr.stage))
        .map<ReceivedEntry>((pr) => {
          const completedAt = deriveCompletedAt(pr);
          const lines: ReceivedLine[] = (pr.lines ?? []).map((line) => {
            const meta = parseLineNote(line.note);
            const quantity = toNumber(line.quantity) ?? 0;
            const actualUnitPrice = toNumber(line.actualUnitPrice);
            const actualTotalPrice = toNumber(line.actualTotalPrice);
            const receiptUrl = resolveReceiptUrl(meta.receiptUrl);
            return {
              id: line.id,
              itemType: line.itemType,
              unit: line.unit,
              quantity,
              actualUnitPrice,
              actualTotalPrice,
              vendor: meta.vendor,
              vendorBank: meta.vendorBank,
              vendorAccount: meta.vendorAccount,
              receiptRef: meta.receiptRef,
              receiptFilename: meta.receiptFilename ?? undefined,
              receiptUrl,
              comment: meta.comment,
            };
          });
          return {
            id: pr.id,
            refNo: pr.refNo,
            site: pr.site,
            stage: pr.stage,
            completedAt,
            sivNo: pr.sivNo ?? null,
            sivIssuedAt: pr.sivIssuedAt ?? null,
            sivIssuedBy: pr.sivIssuedBy ?? null,
            grnNo: pr.grnNo ?? null,
            grnIssuedAt: pr.grnIssuedAt ?? null,
            grnIssuedBy: pr.grnIssuedBy ?? null,
            lines,
          };
        })
        .sort((a, b) => {
          const timeA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
          const timeB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
          return timeB - timeA;
        });

      setEntries(nextEntries);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load received stock history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (stageFilter && entry.stage !== stageFilter) return false;
      if (!needle) return true;
      const haystack = [
        entry.refNo,
        entry.site ?? "",
        ...entry.lines.flatMap((line) => [
          line.itemType,
          line.vendor ?? "",
          line.receiptRef ?? "",
          line.comment ?? "",
        ]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [entries, search, stageFilter]);

  type TableRow = {
    key: string;
    prId: string;
    refNo: string;
    site: string;
    stage: PRStage;
    completedAt: string | null;
    itemType: string;
    unit: string;
    quantity: number;
    actualUnitPrice: number | null;
    actualTotalPrice: number | null;
    vendor: string;
    receiptRef: string;
    receiptUrl?: string;
    receiptFilename?: string;
    comment: string;
  };

  const rows = useMemo<TableRow[]>(() => {
    return filtered
      .flatMap((entry) =>
        entry.lines.map((line) => ({
          key: `${entry.id}-${line.id}`,
          prId: entry.id,
          refNo: entry.refNo,
          site: entry.site ?? "—",
          stage: entry.stage,
          completedAt: entry.completedAt,
          itemType: line.itemType,
          unit: line.unit,
          quantity: line.quantity,
          actualUnitPrice: line.actualUnitPrice,
          actualTotalPrice: line.actualTotalPrice,
          vendor: line.vendor ?? "—",
          receiptRef: line.receiptRef ?? "—",
          receiptUrl: line.receiptUrl,
          receiptFilename: line.receiptFilename,
          comment: line.comment ?? "—",
        })),
      )
      .sort((a, b) => {
        const timeA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
        const timeB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
        return timeB - timeA;
      });
  }, [filtered]);

  useEffect(() => {
    if (!selectedId) return;
    if (!rows.some((row) => row.prId === selectedId)) {
      setSelectedId(null);
    }
  }, [rows, selectedId]);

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

  const entryById = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);
  const selectedEntry = selectedId ? entryById.get(selectedId) ?? null : null;
  const selectedSubtotal = selectedEntry
    ? selectedEntry.lines.reduce((sum, line) => sum + (line.actualTotalPrice ?? 0), 0)
    : 0;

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

  const downloadDocument = useCallback(
    (docType: "GRN") => {
      if (!selectedEntry) return;
      const number = docType === "GRN" ? selectedEntry.grnNo : selectedEntry.sivNo;
      if (!number) return;
      const issuedAt = docType === "GRN" ? selectedEntry.grnIssuedAt : selectedEntry.sivIssuedAt;
      const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const title = docType === "GRN" ? "Goods Received Note (GRN)" : "Stock Issue Voucher (SIV)";
      const pageWidth = doc.internal.pageSize.getWidth();
      const centerX = pageWidth / 2;
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text(title, centerX, 50, { align: "center" });
      drawLogo(doc, centerX - 40, 70);
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      const headerLines = [
        `Document No: ${number}`,
        `Purchase Request: ${selectedEntry.refNo}`,
        `Site: ${selectedEntry.site ?? "-"}`,
        `Issued: ${issuedAt ? new Date(issuedAt).toLocaleString() : "—"}`,
        `From: `,
        `To: `,
      ];
      const headerStartY = 170;
      headerLines.forEach((line, idx) => {
        doc.text(line, 40, headerStartY + idx * 14);
      });
      const startY = headerStartY + headerLines.length * 14 + 12;
      const qtyTotal = selectedEntry.lines.reduce((sum, line) => sum + (line.quantity ?? 0), 0);
      const priceTotal = selectedEntry.lines.reduce((sum, line) => sum + (line.actualTotalPrice ?? 0), 0);
      autoTable(doc, {
        startY,
        head: [["Item", "Unit", "Qty", "Actual U.Price", "Actual T.Price", "Vendor", "Notes"]],
        body: selectedEntry.lines.map((line) => [
          line.itemType,
          line.unit,
          line.quantity.toLocaleString(undefined, { maximumFractionDigits: 2 }),
          formatCurrency(line.actualUnitPrice),
          formatCurrency(line.actualTotalPrice),
          line.vendor ?? "—",
          line.comment ?? "—",
        ]),
        foot: [
          [
            "Totals",
            "",
            qtyTotal.toLocaleString(undefined, { maximumFractionDigits: 2 }),
            "",
            formatCurrency(priceTotal),
            "",
            "",
          ],
        ],
        styles: { fontSize: 10, cellPadding: 4 },
        headStyles: { fillColor: [53, 116, 130], textColor: 255 },
        footStyles: { fillColor: [240, 240, 240], fontStyle: "bold", fontSize: 12, textColor: [0, 0, 0] },
      });
      doc.save(`${docType}-${number}.pdf`);
    },
    [selectedEntry],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search PR, vendor, item, receipt..."
          className="w-72 rounded-lg border px-3 py-2 text-sm"
        />
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as typeof stageFilter)}
          className="rounded-lg border px-3 py-2 text-sm bg-white"
        >
          <option value="">Stage: All</option>
          <option value="GRN_Inventory">Awaiting Inventory GRN</option>
          <option value="ApprovedDone">Completed & Recorded</option>
        </select>
        <button
          onClick={load}
          className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black"
        >
          Refresh
        </button>
      </div>

      {loading && <div className="text-sm text-gray-500">Loading received stock…</div>}
      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-600">
          {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-gray-500">
          No received stock history found for the selected filters.
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 text-gray-600">
              <tr>
                <th className="px-3 py-2 text-left">PR Ref</th>
                <th className="px-3 py-2 text-left">Site</th>
                <th className="px-3 py-2 text-left">Item</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Actual U.Price</th>
                <th className="px-3 py-2 text-right">Actual T.Price</th>
                <th className="px-3 py-2 text-left">Vendor</th>
                <th className="px-3 py-2 text-left">Receipt</th>
                <th className="px-3 py-2 text-left">Notes</th>
                <th className="px-3 py-2 text-left">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => {
                const isSelected = row.prId === selectedId;
                return (
                  <tr
                    key={row.key}
                    onClick={() => setSelectedId((prev) => (prev === row.prId ? null : row.prId))}
                    className={`cursor-pointer transition ${
                      isSelected ? "bg-cyan-50" : "hover:bg-gray-50"
                    }`}
                  >
                    <td className="px-3 py-2 font-medium text-indigo-600">
                      {row.refNo}
                    </td>
                    <td className="px-3 py-2 text-gray-700">{row.site}</td>
                    <td className="px-3 py-2 text-gray-700">{row.itemType}</td>
                    <td className="px-3 py-2 text-right text-gray-900">
                      {row.quantity.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    <span className="ml-1 text-xs text-gray-500">{row.unit}</span>
                  </td>
                  <td className="px-3 py-2 text-right text-gray-700">
                    {row.actualUnitPrice != null ? formatCurrency(row.actualUnitPrice) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right text-gray-700">
                    {row.actualTotalPrice != null ? formatCurrency(row.actualTotalPrice) : "—"}
                  </td>
                  <td className="px-3 py-2 text-gray-700">{row.vendor}</td>
                  <td className="px-3 py-2 text-gray-700">
                    {row.receiptUrl ? (
                      <a
                        href={row.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline"
                      >
                        {row.receiptFilename ?? "View"}
                      </a>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                    {row.receiptRef !== "—" && (
                      <div className="text-xs text-gray-500">Ref: {row.receiptRef}</div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-gray-600">{row.comment}</td>
                  <td className="px-3 py-2 text-gray-700">
                    <div>{row.stage === "ApprovedDone" ? "Completed" : "Awaiting Inventory"}</div>
                    <div className="text-xs text-gray-500">{formatDateTime(row.completedAt)}</div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedEntry && (
        <div className="rounded-2xl border bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b px-6 py-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Stock receipt detail</h2>
              <div className="mt-1 text-sm text-gray-500">
                Purchase request <span className="font-medium text-gray-700">{selectedEntry.refNo}</span>
                {selectedEntry.site && <> · Site: <span className="font-medium">{selectedEntry.site}</span></>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedId(null)}
                className="rounded-lg border border-gray-300 px-3 py-1 text-sm text-gray-600 hover:bg-gray-50"
              >
                Collapse
              </button>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  selectedEntry.stage === "ApprovedDone"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {selectedEntry.stage === "ApprovedDone" ? "Completed & Recorded" : "Awaiting Inventory"}
              </span>
              <a
                href={`/inventory/purchase-request#${selectedEntry.id}`}
                className="rounded-lg border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50"
              >
                Open PR detail
              </a>
            </div>
          </div>

          <div className="grid gap-4 px-6 py-4 text-sm text-gray-700 md:grid-cols-2">
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500">Recorded on</div>
              <div>{formatDateTime(selectedEntry.completedAt)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500">Actual subtotal</div>
              <div className="font-semibold">
                {selectedSubtotal
                  ? selectedSubtotal.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : "—"}
              </div>
            </div>
          </div>
          <div className="grid gap-4 px-6 pb-4 md:grid-cols-2">
            <DocumentCard
              title="Goods Received Note"
              number={selectedEntry.grnNo}
              issuedAt={selectedEntry.grnIssuedAt}
              actionLabel="Download GRN PDF"
              onDownload={() => downloadDocument("GRN")}
            />
          </div>

          <div className="overflow-x-auto px-6 pb-6">
            <table className="min-w-full divide-y text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Item</th>
                  <th className="px-3 py-2 text-left">Unit</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Actual U.Price</th>
                  <th className="px-3 py-2 text-right">Actual T.Price</th>
                  <th className="px-3 py-2 text-left">Vendor</th>
                  <th className="px-3 py-2 text-left">Receipt</th>
                  <th className="px-3 py-2 text-left">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedEntry.lines.map((line) => (
                  <tr key={line.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2">{line.itemType}</td>
                    <td className="px-3 py-2">{line.unit}</td>
                    <td className="px-3 py-2 text-right">
                      {line.quantity.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right">{formatCurrency(line.actualUnitPrice)}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(line.actualTotalPrice)}</td>
                    <td className="px-3 py-2">
                      <div>{line.vendor ?? "—"}</div>
                      {(line.vendorBank || line.vendorAccount) && (
                        <div className="text-xs text-gray-500">
                          {line.vendorBank && <span>Bank: {line.vendorBank}</span>}
                          {line.vendorBank && line.vendorAccount && <span className="mx-1">•</span>}
                          {line.vendorAccount && <span>Acct: {line.vendorAccount}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-indigo-600">
                      {line.receiptUrl ? (
                        <a href={line.receiptUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          {line.receiptFilename ?? "View receipt"}
                        </a>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                      {line.receiptRef && (
                        <div className="text-xs text-gray-500">Ref: {line.receiptRef}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-gray-600">{line.comment ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DocumentCard({
  title,
  number,
  issuedAt,
  actionLabel,
  onDownload,
}: {
  title: string;
  number?: string | null;
  issuedAt?: string | null;
  actionLabel: string;
  onDownload: () => void;
}) {
  const issuedAtText = issuedAt ? new Date(issuedAt).toLocaleString() : null;
  return (
    <div className="rounded-xl border px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500">{title}</div>
          {number ? (
            <>
              <div className="text-lg font-semibold text-gray-900">{number}</div>
              {issuedAtText && <div className="text-xs text-gray-500">Issued {issuedAtText}</div>}
            </>
          ) : (
            <div className="text-sm text-gray-500">Awaiting record.</div>
          )}
        </div>
        <button
          onClick={number ? onDownload : undefined}
          disabled={!number}
          className="rounded-lg border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
