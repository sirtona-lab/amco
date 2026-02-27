import { useEffect, useMemo, useState } from "react";
import { listSivs, type StockIssueVoucher } from "../../lib/mrfSiv";
import { useNavigate } from "react-router-dom";
import StatusPill from "../../components/StatusPill";

export default function SivList() {
  const navigate = useNavigate();
  const [sivs, setSivs] = useState<StockIssueVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSivs();
      setSivs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load SIVs");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    if (!query.trim()) return sivs;
    const needle = query.trim().toLowerCase();
    return sivs.filter((siv) =>
      [siv.sivNumber, siv.issuedToName, siv.mrf?.requestorDepartment ?? "", siv.mrf?.id ?? ""]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(needle)),
    );
  }, [query, sivs]);

  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Stock Issue Vouchers</h1>
          <p className="text-sm text-slate-600">View and download issued SIVs linked to Material Requests.</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <input
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Search SIV / dept / requestor"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            onClick={refresh}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      {loading ? (
        <div className="text-sm text-slate-600">Loading...</div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-2">SIV #</th>
                <th className="px-4 py-2">MRF</th>
                <th className="px-4 py-2">Issued To</th>
                <th className="px-4 py-2">Department</th>
                <th className="px-4 py-2">Issued Date</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Distribution</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((siv) => (
                <tr key={siv.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-800">{siv.sivNumber}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {siv.mrf?.id ? (
                      <button
                        className="text-blue-600 hover:underline"
                        onClick={() => navigate(`/inventory/mrf-siv?mrfId=${siv.mrf?.id}`)}
                      >
                        {siv.mrf?.id.slice(0, 8)}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{siv.issuedToName}</td>
                  <td className="px-4 py-3 text-slate-700">{siv.mrf?.requestorDepartment ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {siv.issueDate ? new Date(siv.issueDate).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill text={siv.status} tone={siv.status === "ISSUED" ? "success" : "warn"} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {siv.sentToFinanceAt ? (
                      <div className="text-emerald-700">Finance: {new Date(siv.sentToFinanceAt).toLocaleString()}</div>
                    ) : (
                      <div className="text-amber-700">Finance: pending</div>
                    )}
                    {siv.sentToDepartmentAt ? (
                      <div className="text-emerald-700">
                        Department: {new Date(siv.sentToDepartmentAt).toLocaleString()}
                      </div>
                    ) : (
                      <div className="text-amber-700">Department: pending</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => navigate(`/inventory/sivs/${siv.id}`)}
                      className="text-blue-600 hover:underline"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-slate-500">
                    No SIVs found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
