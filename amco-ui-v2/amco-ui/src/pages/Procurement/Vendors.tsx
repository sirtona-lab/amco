import { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "../../components/Modal";
import { useAuth } from "../../context/AuthContext";
import {
  createVendor,
  deleteVendor,
  listVendors,
  updateVendor,
  type UpsertVendorInput,
  type Vendor,
} from "../../lib/vendors";

type ModalMode = "create" | "edit" | "view";

const EMPTY_FORM: UpsertVendorInput = {
  name: "",
  contactName: "",
  email: "",
  phone: "",
  address: "",
  category: "",
  status: "",
  notes: "",
  bankName: "",
  bankAccount: "",
};

function normalizeOptional(value?: string | null) {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function VendorsPage() {
  const { user } = useAuth();
  const canEdit =
    user?.role === "ProcurementOfficer" ||
    user?.role === "FieldProcurement" ||
    user?.role === "LogisticsOfficer" ||
    user?.role === "LogisticsManager";

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("create");
  const [activeVendor, setActiveVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState<UpsertVendorInput>(() => ({ ...EMPTY_FORM }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  const load = useCallback(
    async (term: string) => {
      setError(null);
      setLoading(true);
      try {
        const data = await listVendors(term || undefined);
        setVendors(data);
      } catch (err: any) {
        const message = err?.message ?? "Failed to load vendors";
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    load(debouncedSearch);
  }, [debouncedSearch, load]);

  const closeModal = () => {
    setModalOpen(false);
    setModalMode("create");
    setActiveVendor(null);
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setSaving(false);
  };

  const openCreateModal = () => {
    setModalMode("create");
    setActiveVendor(null);
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (vendor: Vendor) => {
    setModalMode("edit");
    setActiveVendor(vendor);
    setForm({
      name: vendor.name ?? "",
      contactName: vendor.contactName ?? "",
      email: vendor.email ?? "",
      phone: vendor.phone ?? "",
      address: vendor.address ?? "",
      category: vendor.category ?? "",
      status: vendor.status ?? "",
      notes: vendor.notes ?? "",
      bankName: vendor.bankName ?? "",
      bankAccount: vendor.bankAccount ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openViewModal = (vendor: Vendor) => {
    setModalMode("view");
    setActiveVendor(vendor);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) return;

    const name = form.name?.trim() ?? "";
    if (!name) {
      setFormError("Vendor name is required.");
      return;
    }

    const bankName = form.bankName?.trim() ?? "";
    const bankAccount = form.bankAccount?.trim() ?? "";
    if (!bankName || !bankAccount) {
      setFormError("Bank name and account are required.");
      return;
    }

    const payload: UpsertVendorInput = {
      name,
      contactName: normalizeOptional(form.contactName),
      email: normalizeOptional(form.email),
      phone: normalizeOptional(form.phone),
      address: normalizeOptional(form.address),
      category: normalizeOptional(form.category),
      status: normalizeOptional(form.status),
      notes: normalizeOptional(form.notes),
      bankName,
      bankAccount,
    };

    setSaving(true);
    setFormError(null);
    try {
      if (modalMode === "edit" && activeVendor) {
        await updateVendor(activeVendor.id, payload);
      } else {
        await createVendor(payload);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("vendors:refresh"));
      }
      closeModal();
      load(debouncedSearch);
    } catch (err: any) {
      const message = err?.message ?? "Failed to save vendor";
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (vendor: Vendor) => {
    if (!canEdit) return;
    const confirmed = window.confirm(`Delete vendor “${vendor.name}”?`);
    if (!confirmed) return;

    try {
      setDeletingId(vendor.id);
      await deleteVendor(vendor.id);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("vendors:refresh"));
      }
      await load(debouncedSearch);
    } catch (err: any) {
      const message = err?.message ?? "Failed to delete vendor";
      setError(message);
    } finally {
      setDeletingId(null);
    }
  };

  const modalTitle = useMemo(() => {
    if (modalMode === "create") return "Add Vendor";
    if (modalMode === "edit") return `Edit Vendor`;
    return activeVendor ? activeVendor.name : "Vendor Details";
  }, [modalMode, activeVendor]);

  return (
    <div className="flex h-full w-full flex-col gap-5 bg-gray-100 p-5">
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Vendor Directory</h1>
          <p className="text-sm text-slate-500">Keep supplier information complete and up to date.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:ring-2 focus-within:ring-cyan-500">
            <svg
              className="mr-2 h-4 w-4 text-slate-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-48 border-none text-sm outline-none"
              placeholder="Search name, contact, category…"
            />
          </div>
          <button
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            onClick={() => setSearch("")}
            disabled={!search}
          >
            Clear
          </button>
          <button
            onClick={openCreateModal}
            disabled={!canEdit}
            className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            + Add Vendor
          </button>
        </div>
      </header>

      <section className="flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {error && (
          <div className="border-b border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {loading ? (
          <div className="flex h-48 items-center justify-center text-sm text-slate-500">Loading vendors…</div>
        ) : vendors.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
            <p>No vendors found.</p>
            {canEdit && (
              <button onClick={openCreateModal} className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm font-semibold text-cyan-700 hover:bg-cyan-100">
                Add the first vendor
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Vendor</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Bank Details</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {vendors.map((vendor) => (
                  <tr key={vendor.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900">{vendor.name}</div>
                      {vendor.address && <div className="text-xs text-slate-500">{vendor.address}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{vendor.contactName ?? "—"}</div>
                      {(vendor.email || vendor.phone) && (
                        <div className="text-xs text-slate-500">
                          {[vendor.email, vendor.phone].filter(Boolean).join(" • ")}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {vendor.bankName || vendor.bankAccount ? (
                        <div className="text-slate-800">
                          {vendor.bankName ?? "—"}
                          {vendor.bankAccount && (
                            <div className="text-xs text-slate-500">Acct: {vendor.bankAccount}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{vendor.category ?? "—"}</td>
                    <td className="px-4 py-3">
                      {vendor.status ? (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                          {vendor.status}
                        </span>
                      ) : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(vendor.updatedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openViewModal(vendor)}
                          className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          View
                        </button>
                        {canEdit && (
                          <>
                            <button
                              onClick={() => openEditModal(vendor)}
                              className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-100"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(vendor)}
                              disabled={deletingId === vendor.id}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {deletingId === vendor.id ? "Deleting…" : "Delete"}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={modalTitle}
        footer={
          modalMode === "view" ? (
            <button onClick={closeModal} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Close
            </button>
          ) : (
            <>
              <button
                onClick={closeModal}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                type="button"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="vendor-form"
                disabled={saving}
                className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {saving ? "Saving…" : "Save Vendor"}
              </button>
            </>
          )
        }
      >
        {modalMode === "view" && activeVendor ? (
          <div className="grid gap-4">
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Vendor Name</div>
              <div className="text-base font-semibold text-slate-900">{activeVendor.name}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Contact Person</div>
                <div className="text-sm text-slate-800">{activeVendor.contactName ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Phone</div>
                <div className="text-sm text-slate-800">{activeVendor.phone ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Email</div>
                <div className="text-sm text-slate-800">{activeVendor.email ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Category</div>
                <div className="text-sm text-slate-800">{activeVendor.category ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Status</div>
                <div className="text-sm text-slate-800">{activeVendor.status ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Address</div>
                <div className="text-sm text-slate-800">{activeVendor.address ?? "—"}</div>
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Notes</div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 whitespace-pre-wrap">
                {activeVendor.notes?.trim() ? activeVendor.notes : "—"}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Bank Name</div>
                <div className="text-sm text-slate-800">{activeVendor.bankName ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Account Number</div>
                <div className="text-sm text-slate-800">{activeVendor.bankAccount ?? "—"}</div>
              </div>
            </div>
            <div className="grid gap-3 text-xs text-slate-500 sm:grid-cols-2">
              <div>Created: {formatDate(activeVendor.createdAt)}</div>
              <div>Updated: {formatDate(activeVendor.updatedAt)}</div>
            </div>
          </div>
        ) : (
          <form id="vendor-form" className="grid gap-4" onSubmit={handleSubmit}>
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </div>
            )}
            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="vendor-name">
                Vendor Name<span className="text-rose-500">*</span>
              </label>
              <input
                id="vendor-name"
                required
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                placeholder="e.g. Addis Building Supplies"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-contact">
                  Contact Person
                </label>
                <input
                  id="vendor-contact"
                  value={form.contactName ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, contactName: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="Full name"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-phone">
                  Phone
                </label>
                <input
                  id="vendor-phone"
                  value={form.phone ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="+251..."
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-email">
                  Email
                </label>
                <input
                  id="vendor-email"
                  type="email"
                  value={form.email ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="name@company.com"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-category">
                  Category
                </label>
                <input
                  id="vendor-category"
                  value={form.category ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="e.g. Construction materials"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-status">
                  Status
                </label>
                <input
                  id="vendor-status"
                  value={form.status ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="Active, Preferred…"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="vendor-address">
                Address
              </label>
              <textarea
                id="vendor-address"
                value={form.address ?? ""}
                onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                rows={2}
                placeholder="Office location, city"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-bank-name">
                  Bank Name
                </label>
                <input
                  id="vendor-bank-name"
                  value={form.bankName ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, bankName: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="e.g. Commercial Bank of Ethiopia"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="vendor-bank-account">
                  Account Number
                </label>
                <input
                  id="vendor-bank-account"
                  value={form.bankAccount ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, bankAccount: event.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                  placeholder="Account number"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="vendor-notes">
                Notes
              </label>
              <textarea
                id="vendor-notes"
                value={form.notes ?? ""}
                onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                rows={4}
                placeholder="Payment terms, delivery preferences, internal comments…"
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
