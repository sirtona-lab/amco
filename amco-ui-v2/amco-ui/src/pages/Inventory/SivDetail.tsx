import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { finalizeSiv, getSiv, resendSiv, type StockIssueVoucher } from "../../lib/mrfSiv";
import StatusPill from "../../components/StatusPill";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useAuth } from "../../context/AuthContext";

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function buildPdf(siv: StockIssueVoucher) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(`Stock Issue Voucher ${siv.sivNumber}`, 14, 16);
  doc.setFontSize(10);
  doc.text(`Issue Date: ${formatDate(siv.issueDate)}`, 14, 24);
  doc.text(`Issued To: ${siv.issuedToName}`, 14, 30);
  doc.text(`Department: ${siv.mrf?.requestorDepartment ?? "—"}`, 14, 36);
  doc.text(`Linked MRF: ${siv.mrf?.id ?? "—"}`, 14, 42);

  autoTable(doc, {
    startY: 50,
    head: [["Item", "Unit", "Issued Qty", "Requested"]],
    body: siv.items.map((item) => [
      item.itemName,
      item.unit,
      item.issuedQty,
      item.requestedQty ?? "",
    ]),
  });

  const y = (doc as any).lastAutoTable?.finalY ?? 80;
  doc.text("Signatures", 14, y + 12);
  doc.text("Storekeeper: __________________", 14, y + 20);
  doc.text("Receiver: _____________________", 14, y + 28);
  doc.text("Finance: ______________________", 14, y + 36);
  return doc;
}

export default function SivDetail() {
  const params = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const sivId = params.id || searchParams.get("sivId") || "";
  const { role } = useAuth();
  const [siv, setSiv] = useState<StockIssueVoucher | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [notifyFinance, setNotifyFinance] = useState(true);
  const [notifyDepartment, setNotifyDepartment] = useState(true);

  useEffect(() => {
    if (!sivId) return;
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sivId]);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getSiv(sivId);
      setSiv(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load SIV");
    } finally {
      setLoading(false);
    }
  };

  const isStore = role === "StoreKeeper" || role === "InventoryManager";
  const canFinalize = siv?.status === "DRAFT" && isStore;

  const download = () => {
    if (!siv) return;
    const doc = buildPdf(siv);
    doc.save(`${siv.sivNumber || siv.id}.pdf`);
  };

  const finalize = async () => {
    if (!siv?.mrfId) return;
    setBusy(true);
    setError(null);
    try {
      await finalizeSiv(siv.mrfId, siv.id, {
        note: note || undefined,
        notifyFinance,
        notifyDepartment,
      });
      await refresh();
    } catch (err: any) {
      setError(err?.message ?? "Failed to finalize");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError(null);
    try {
      await resendSiv(sivId, { notifyFinance, notifyDepartment });
      await refresh();
    } catch (err: any) {
      setError(err?.message ?? "Failed to resend");
    } finally {
      setBusy(false);
    }
  };

  const badgeTone = useMemo(() => {
    if (!siv) return "info";
    return siv.status === "ISSUED" ? "success" : "warn";
  }, [siv]);

  if (!sivId) return <div className="p-4 text-sm text-rose-700">Missing SIV id</div>;

  return (
    <div className="p-4 space-y-3">
      {error && <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      {loading ? (
        <div className="text-sm text-slate-600">Loading...</div>
      ) : siv ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-800">SIV {siv.sivNumber}</h1>
              <div className="text-sm text-slate-600">Linked MRF: {siv.mrfId}</div>
            </div>
            <StatusPill text={siv.status} tone={badgeTone as any} />
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={download}
                className="rounded-md border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
              >
                Download PDF
              </button>
              {isStore && (
                <button
                  onClick={resend}
                  disabled={busy}
                  className="rounded-md border border-blue-200 px-3 py-2 text-sm text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                >
                  Resend Notifications
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-white p-3 lg:col-span-2">
              <div className="text-sm font-medium text-slate-800 mb-2">Items Issued</div>
              <div className="overflow-hidden rounded border border-slate-100">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2">Requested</th>
                      <th className="px-3 py-2">Issued</th>
                    </tr>
                  </thead>
                  <tbody>
                    {siv.items.map((it) => (
                      <tr key={it.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-800">{it.itemName}</td>
                        <td className="px-3 py-2 text-slate-700">{it.unit}</td>
                        <td className="px-3 py-2 text-slate-700">{it.requestedQty ?? "—"}</td>
                        <td className="px-3 py-2 text-slate-800 font-medium">{it.issuedQty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-md border border-slate-200 bg-white p-3 text-sm">
                <div className="font-medium text-slate-800 mb-1">Details</div>
                <div className="text-slate-700">Issued to: {siv.issuedToName}</div>
                <div className="text-slate-700">Issued by: {siv.issuedBy}</div>
                <div className="text-slate-700">Issue date: {formatDate(siv.issueDate)}</div>
                <div className="text-slate-700">Department: {siv.mrf?.requestorDepartment ?? "—"}</div>
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-3 text-sm">
                <div className="font-medium text-slate-800 mb-1">Distribution</div>
                <div className={siv.sentToFinanceAt ? "text-emerald-700" : "text-amber-700"}>
                  Finance: {siv.sentToFinanceAt ? formatDate(siv.sentToFinanceAt) : "pending"}
                </div>
                <div className={siv.sentToDepartmentAt ? "text-emerald-700" : "text-amber-700"}>
                  Department: {siv.sentToDepartmentAt ? formatDate(siv.sentToDepartmentAt) : "pending"}
                </div>
              </div>
              {isStore && (
                <div className="rounded-md border border-slate-200 bg-white p-3 text-sm space-y-2">
                  <div className="font-medium text-slate-800">Finalize / Resend</div>
                  <textarea
                    className="w-full rounded border border-slate-200 px-2 py-1 text-sm"
                    placeholder="Issuance note (optional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={notifyFinance} onChange={(e) => setNotifyFinance(e.target.checked)} />{" "}
                    Send to Finance
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={notifyDepartment}
                      onChange={(e) => setNotifyDepartment(e.target.checked)}
                    />{" "}
                    Send to Department
                  </label>
                  {canFinalize && (
                    <button
                      onClick={finalize}
                      disabled={busy}
                      className="w-full rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Issue & Distribute
                    </button>
                  )}
                  {!canFinalize && (
                    <div className="text-xs text-slate-500">
                      Finalize enabled only when SIV status is DRAFT.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="text-sm text-slate-600">SIV not found.</div>
      )}
    </div>
  );
}
