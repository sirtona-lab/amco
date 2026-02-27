import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import StatusPill from "../../components/StatusPill";
import Modal from "../../components/Modal";
import {
  createMaterialRequest,
  listMaterialRequests,
  performMaterialRequestAction,
  type MaterialRequest,
  type MaterialRequestStage,
  updateMaterialRequest,
} from "../../lib/materialRequests";
import { createInventoryItem, listInventory, type InventoryItem } from "../../lib/inventory";
import { UNIT_OPTIONS } from "../../data/inventory-data";

type NewItem = { id: string; name: string; qty: number; unit: string; note?: string; inventoryId?: string | null; code?: string | null };
type EditableItem = {
  key: string;
  id?: string | null;
  name: string;
  qty: number;
  unit: string;
  note?: string;
  inventoryId?: string | null;
  code?: string | null;
  inventoryStatus?: string | null;
  inventoryIsNew?: boolean | null;
};

const STAGE_LABEL: Record<MaterialRequestStage, string> = {
  Submitted: "Submitted",
  StoreReviewed: "Store Reviewed",
  AwaitingLogistics: "Awaiting Logistics",
  AwaitingPlantApproval: "Awaiting Plant Approval",
  AwaitingProcurement: "Awaiting Procurement",
  Completed: "Completed",
  Cancelled: "Cancelled",
};

const STAGE_TONE: Record<MaterialRequestStage, "info" | "warn" | "success" | "danger"> = {
  Submitted: "info",
  StoreReviewed: "info",
  AwaitingLogistics: "warn",
  AwaitingPlantApproval: "warn",
  AwaitingProcurement: "info",
  Completed: "success",
  Cancelled: "danger",
};

const STAGES: MaterialRequestStage[] = [
  "Submitted",
  "StoreReviewed",
  "AwaitingLogistics",
  "AwaitingPlantApproval",
  "AwaitingProcurement",
  "Completed",
  "Cancelled",
];
const EDITABLE_STAGES = new Set<MaterialRequestStage>(["Submitted", "StoreReviewed"]);

const TRIAGE_OPTIONS = [
  { value: "OK" as const, label: "Available" },
  { value: "PARTIAL" as const, label: "Partial" },
  { value: "OUT" as const, label: "Out of stock" },
];

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).slice(2, 10);
}

function parseQuantity(q: string) {
  const num = Number(q);
  return Number.isFinite(num) ? num : q;
}

function formatInventoryLabel(item: InventoryItem) {
  return (item.nameAm || item.nameEn || item.code || "") + (item.code ? ` (${item.code})` : "");
}

export default function MaterialRequests() {
  const { user, role } = useAuth();
  const navigate = useNavigate();

  const [requests, setRequests] = useState<MaterialRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState<MaterialRequestStage | "">("");
  const [includeClosed, setIncludeClosed] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const [openNew, setOpenNew] = useState(false);
  const [site, setSite] = useState(() => user?.site ?? "Project A");
  const [requester, setRequester] = useState(() => user?.email ?? "");
  const [purpose, setPurpose] = useState("");
  const [items, setItems] = useState<NewItem[]>([
    { id: randomId(), name: "", qty: 1, unit: "pcs", inventoryId: null, code: null },
  ]);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const inventoryFetchRef = useRef<Promise<InventoryItem[]> | null>(null);
  const [editModal, setEditModal] = useState<{
    mr: MaterialRequest;
    site: string;
    requester: string;
    purpose: string;
    items: EditableItem[];
    error: string | null;
    saving: boolean;
  } | null>(null);
  const [pendingInventoryCreate, setPendingInventoryCreate] = useState<{
    targetKey: string;
    label: string;
    resolve: (item?: InventoryItem) => void;
    reject: (err?: any) => void;
  } | null>(null);
  const [newInventoryUnit, setNewInventoryUnit] = useState("pcs");
  const [newInventoryCategory, setNewInventoryCategory] = useState("");
  const [newInventoryError, setNewInventoryError] = useState<string | null>(null);
  const [newInventorySaving, setNewInventorySaving] = useState(false);
  const [partialModal, setPartialModal] = useState<{
    mrId: string;
    refNo: string;
    items: MaterialRequest["items"];
    fulfillment: Record<string, { selected: boolean; quantity: number; available?: number | null; locked?: boolean }>;
    comment: string;
    error?: string | null;
  } | null>(null);
  const [noteModal, setNoteModal] = useState<{
    mrId: string;
    refNo: string;
    triage: "OK" | "OUT";
    comment: string;
  } | null>(null);
  const [cancelModal, setCancelModal] = useState<{
    id: string;
    refNo: string;
    comment: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const ensureInventoryData = useCallback(async () => {
    if (inventoryLoaded) return inventory;
    if (!inventoryFetchRef.current) {
      inventoryFetchRef.current = listInventory()
        .then((data) => {
          setInventory(data);
          setInventoryLoaded(true);
          return data;
        })
        .catch((err) => {
          setInventoryLoaded(false);
          throw err;
        })
        .finally(() => {
          inventoryFetchRef.current = null;
        });
    }
    return inventoryFetchRef.current!;
  }, [inventory, inventoryLoaded]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listMaterialRequests({
        stage: stageFilter || undefined,
        includeClosed,
      });
      setRequests(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load material requests");
    } finally {
      setLoading(false);
    }
  }, [stageFilter, includeClosed]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!openNew) return;
    ensureInventoryData().catch(() => {
      /* ignore inventory load errors in create modal */
    });
  }, [openNew, ensureInventoryData]);

  const filtered = useMemo(() => {
    if (!query.trim()) return requests;
    const needle = query.trim().toLowerCase();
    return requests.filter((mr) =>
      [mr.refNo, mr.site, mr.requester, mr.purpose ?? ""].some((field) =>
        field.toLowerCase().includes(needle),
      ),
    );
  }, [requests, query]);

  const canCreate = role === "Operations" || role === "PlantManager";
  const canTriage = role === "StoreKeeper" || role === "InventoryManager";
  const canCancel = (mr?: MaterialRequest) => mr && user?.email && mr.requester === user.email;

  const resetForm = () => {
    setSite(user?.site ?? "Project A");
    setRequester(user?.email ?? "");
    setPurpose("");
    setItems([{ id: randomId(), name: "", qty: 1, unit: "pcs", inventoryId: null, code: null }]);
    setFormError(null);
  };

  const addItem = () =>
    setItems((prev) => [...prev, { id: randomId(), name: "", qty: 1, unit: "pcs", inventoryId: null, code: null }]);

  const updateItem = (id: string, patch: Partial<NewItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const removeItem = (id: string) =>
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.id !== id)));

  const startEdit = (mr: MaterialRequest) => {
    ensureInventoryData().catch(() => {
      /* ignore inventory load errors in edit modal */
    });
    setEditModal({
      mr,
      site: mr.site,
      requester: mr.requester,
      purpose: mr.purpose ?? "",
      items: mr.items.map((item) => {
        const parsedQty = parseQuantity(item.quantity);
        const qtyNumber = Number(parsedQty);
        return {
          key: item.id ?? randomId(),
          id: item.id,
          name: item.name,
          qty: Number.isFinite(qtyNumber) ? qtyNumber : 0,
          unit: item.unit,
          note: item.note ?? "",
          inventoryId: item.inventoryItemId ?? null,
          code: item.inventoryItem?.code ?? null,
          inventoryStatus: item.inventoryItem?.status ?? null,
          inventoryIsNew: item.inventoryItem?.isNew ?? null,
        } as EditableItem;
      }),
      error: null,
      saving: false,
    });
  };

  const updateEditItem = (key: string, patch: Partial<EditableItem>) =>
    setEditModal((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((it) => (it.key === key ? { ...it, ...patch } : it)),
          }
        : prev,
    );

  const addEditItem = () =>
    setEditModal((prev) =>
      prev
        ? {
            ...prev,
            items: [
              ...prev.items,
              { key: randomId(), id: null, name: "", qty: 1, unit: "pcs", note: "", inventoryId: null },
            ],
          }
        : prev,
    );

  const removeEditItem = (key: string) =>
    setEditModal((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      return { ...prev, items: prev.items.filter((it) => it.key !== key) };
    });

  const handleCreateInventoryForRow = (targetKey: string, label: string) =>
    new Promise<InventoryItem | undefined>((resolve, reject) => {
      setNewInventoryError(null);
      setNewInventoryUnit("pcs");
      setNewInventoryCategory("");
      setPendingInventoryCreate({ targetKey, label, resolve, reject });
    });

  const cancelInventoryCreate = () => {
    if (pendingInventoryCreate) {
      pendingInventoryCreate.resolve(undefined);
    }
    setPendingInventoryCreate(null);
    setNewInventoryError(null);
    setNewInventorySaving(false);
  };

  const submitNewInventory = async () => {
    if (!pendingInventoryCreate) return;
    const label = pendingInventoryCreate.label.trim();
    const unit = newInventoryUnit.trim() || "pcs";
    setNewInventorySaving(true);
    setNewInventoryError(null);
    try {
      const created = await createInventoryItem({
        nameAm: label,
        nameEn: label,
        unitEn: unit,
        unitAm: unit,
        category: newInventoryCategory.trim() || undefined,
        status: "NEW",
        isNew: true,
      });
      setInventory((prev) => [created, ...prev]);
      setInventoryLoaded(true);
      updateEditItem(pendingInventoryCreate.targetKey, {
        name: label,
        unit: created.unitEn ?? unit,
        inventoryId: created.id,
        code: created.code ?? null,
        inventoryStatus: created.status ?? null,
        inventoryIsNew: created.isNew ?? null,
      });
      pendingInventoryCreate.resolve(created);
      setPendingInventoryCreate(null);
    } catch (err: any) {
      setNewInventoryError(err?.message ?? "Failed to create inventory item");
    } finally {
      setNewInventorySaving(false);
    }
  };

  const submitNew = async () => {
    if (!site.trim()) {
      setFormError("Site is required");
      return;
    }
    if (!requester.trim()) {
      setFormError("Requester is required");
      return;
    }
    const invalid = items.some((it) => !it.name.trim() || !it.unit.trim() || !(it.qty > 0));
    if (invalid) {
      setFormError("Each item needs a name, unit and quantity greater than zero.");
      return;
    }
    setFormError(null);

    setCreating(true);
    try {
      await createMaterialRequest({
        site: site.trim(),
        requester: requester.trim(),
        requesterRole: role ?? undefined,
        purpose: purpose.trim() || undefined,
        items: items.map((it) => ({
          name: it.name.trim(),
          unit: it.unit.trim(),
          quantity: it.qty,
          note: it.note?.trim() || undefined,
          inventoryItemId: it.inventoryId || undefined,
        })),
      });
      setOpenNew(false);
      resetForm();
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to create material request");
    } finally {
      setCreating(false);
    }
  };

  const submitEdit = async () => {
    if (!editModal) return;
    const site = editModal.site.trim();
    const requester = editModal.requester.trim();
    const purpose = editModal.purpose.trim();
    if (!site) {
      setEditModal((prev) => (prev ? { ...prev, error: "Site is required" } : prev));
      return;
    }
    if (!requester) {
      setEditModal((prev) => (prev ? { ...prev, error: "Requester is required" } : prev));
      return;
    }
    if (!editModal.items.length) {
      setEditModal((prev) => (prev ? { ...prev, error: "Add at least one item." } : prev));
      return;
    }
    const normalized = editModal.items.map((it) => ({
      id: it.id ?? undefined,
      name: it.name.trim(),
      unit: it.unit.trim(),
      quantity: Number(it.qty),
      note: it.note?.trim() || undefined,
      inventoryItemId: it.inventoryId ?? null,
    }));
    if (normalized.some((it) => !it.name || !it.unit || !Number.isFinite(it.quantity) || it.quantity <= 0)) {
      setEditModal((prev) =>
        prev ? { ...prev, error: "Each item needs a name, unit and quantity greater than zero." } : prev,
      );
      return;
    }

    setEditModal((prev) => (prev ? { ...prev, saving: true, error: null } : prev));
    try {
      await updateMaterialRequest(editModal.mr.id, {
        site,
        requester,
        purpose: purpose || undefined,
        items: normalized,
      });
      setEditModal(null);
      await load();
    } catch (err: any) {
      setEditModal((prev) =>
        prev ? { ...prev, saving: false, error: err?.message ?? "Failed to update material request" } : prev,
      );
    }
  };

  const handleTriage = async (mr: MaterialRequest, triage: "OK" | "OUT" | "PARTIAL") => {
    if (triage === "PARTIAL") {
      let latestInventory = inventory;
      try {
        latestInventory = await ensureInventoryData();
      } catch {
        // ignore loading errors; we'll fallback to whatever is cached
      }
      const inventoryLookup = new Map<string, InventoryItem>();
      latestInventory.forEach((inv) => inventoryLookup.set(inv.id, inv));
      const fulfillment: Record<string, { selected: boolean; quantity: number; available?: number | null; locked?: boolean }> = {};
      mr.items.forEach((item) => {
        const requestedRaw = parseQuantity(item.quantity);
        const requested = Number(requestedRaw);
        const normalized = Number.isFinite(requested) && requested > 0 ? requested : 0;
        const invRecord = item.inventoryItemId ? inventoryLookup.get(item.inventoryItemId) : undefined;
        const stock =
          invRecord && typeof invRecord.stock === "number" && Number.isFinite(invRecord.stock)
            ? Number(invRecord.stock)
            : null;
        fulfillment[item.id] = {
          selected: false,
          quantity: normalized,
          available: stock ?? undefined,
          locked: stock != null && item.inventoryItemId != null,
        };
      });
      setPartialModal({
        mrId: mr.id,
        refNo: mr.refNo,
        items: mr.items,
        fulfillment,
        comment: "",
        error: null,
      });
      return;
    }

    setNoteModal({ mrId: mr.id, refNo: mr.refNo, triage, comment: "" });
  };

  const togglePartialSelection = (itemId: string) => {
    setPartialModal((prev) => {
      if (!prev) return prev;
      const current = prev.fulfillment[itemId];
      if (!current) return prev;
      const nextSelected = !current.selected;
      const item = prev.items.find((it) => it.id === itemId);
      const requestedNumber = Number(parseQuantity(item?.quantity ?? "0"));
      const normalizedRequested = Number.isFinite(requestedNumber) && requestedNumber > 0 ? requestedNumber : 0;
      const available = current.available ?? null;
      const locked = current.locked ?? false;
      if (nextSelected && locked) {
        if (available == null || available <= 0) {
          return {
            ...prev,
            error: `No stock available for ${item?.name ?? "this item"}.`,
          };
        }
        if (normalizedRequested > available + 1e-6) {
          return {
            ...prev,
            error: `Not enough stock to issue ${item?.name ?? "this item"} (need ${normalizedRequested}, have ${available}).`,
          };
        }
      }
      let nextQuantity = current.quantity;
      if (nextSelected) {
        if (locked) {
          const safeAvailable = typeof available === "number" ? available : 0;
          nextQuantity = Math.min(normalizedRequested || 0, safeAvailable);
        } else if (nextQuantity <= 0) {
          nextQuantity = normalizedRequested;
        }
      }
      return {
        ...prev,
        fulfillment: {
          ...prev.fulfillment,
          [itemId]: { ...current, selected: nextSelected, quantity: nextQuantity },
        },
        error: null,
      };
    });
  };

  const updatePartialQuantity = (itemId: string, quantity: number) => {
    setPartialModal((prev) => {
      if (!prev) return prev;
      const entry = prev.fulfillment[itemId];
      if (!entry || entry.locked) return prev;
      return {
        ...prev,
        fulfillment: {
          ...prev.fulfillment,
          [itemId]: { ...entry, quantity: quantity > 0 ? quantity : 0 },
        },
        error: null,
      };
    });
  };

  const submitPartialTriage = async () => {
    if (!partialModal) return;
    const fulfilledItems = Object.entries(partialModal.fulfillment)
      .filter(([, entry]) => entry.selected && entry.quantity > 0)
      .map(([id, entry]) => ({ id, quantity: entry.quantity }));
    if (!fulfilledItems.length) {
      setPartialModal((prev) =>
        prev ? { ...prev, error: "Select at least one item and specify a quantity to issue from stock." } : prev,
      );
      return;
    }

    for (const item of fulfilledItems) {
      const mrItem = partialModal.items.find((it) => it.id === item.id);
      if (!mrItem) {
        setPartialModal((prev) =>
          prev ? { ...prev, error: "One or more selected items are invalid. Please retry." } : prev,
        );
        return;
      }
      const requested = Number(parseQuantity(mrItem.quantity));
      if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
        setPartialModal((prev) =>
          prev ? { ...prev, error: "Issued quantities must be greater than zero." } : prev,
        );
        return;
      }
      if (Number.isFinite(requested) && requested > 0 && item.quantity > requested + 1e-6) {
        setPartialModal((prev) =>
          prev ? { ...prev, error: `Cannot issue more than requested for ${mrItem.name}.` } : prev,
        );
        return;
      }
      const fulfillmentEntry = partialModal.fulfillment[item.id];
      const available = fulfillmentEntry?.available;
      if (fulfillmentEntry?.locked && typeof available === "number" && item.quantity > available + 1e-6) {
        setPartialModal((prev) =>
          prev ? { ...prev, error: `Not enough stock to issue ${mrItem.name}.` } : prev,
        );
        return;
      }
    }

    setBusyId(partialModal.mrId);
    try {
      await performMaterialRequestAction(partialModal.mrId, {
        action: "store-review",
        triageResult: "PARTIAL",
        fulfilledItems,
        comment: partialModal.comment.trim() || undefined,
      });
      setPartialModal(null);
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to submit partial triage");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = (mr: MaterialRequest) => {
    setCancelModal({ id: mr.id, refNo: mr.refNo, comment: "" });
  };

  const submitCancel = async () => {
    if (!cancelModal) return;
    setBusyId(cancelModal.id);
    try {
      await performMaterialRequestAction(cancelModal.id, {
        action: "cancel",
        comment: cancelModal.comment.trim() || undefined,
      });
      setCancelModal(null);
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to cancel request");
    } finally {
      setBusyId(null);
    }
  };

  const handlePlantApprove = async (mrId: string) => {
    setBusyId(mrId);
    try {
      await performMaterialRequestAction(mrId, { action: "plant-approve" });
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to approve material request");
    } finally {
      setBusyId(null);
    }
  };

  const handleLogisticsIssue = async (mrId: string) => {
    setBusyId(mrId);
    try {
      await performMaterialRequestAction(mrId, { action: "logistics-issue" });
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to record issuance");
    } finally {
      setBusyId(null);
    }
  };

  const submitTriageNote = async () => {
    if (!noteModal) return;
    setBusyId(noteModal.mrId);
    try {
      await performMaterialRequestAction(noteModal.mrId, {
        action: "store-review",
        triageResult: noteModal.triage,
        comment: noteModal.comment.trim() || undefined,
      });
      setNoteModal(null);
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to update material request");
    } finally {
      setBusyId(null);
    }
  };
  return (
    <div className="mx-auto max-w-7xl">
      {actionError && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          <div className="flex items-start justify-between gap-3">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-xs text-rose-600 hover:underline">
              Dismiss
            </button>
          </div>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold text-gray-800">Material Requests</h1>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ref / site / requester"
          className="w-72 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as MaterialRequestStage | "")}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All stages</option>
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABEL[stage]}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            className="rounded border-gray-300"
            checked={includeClosed}
            onChange={(e) => setIncludeClosed(e.target.checked)}
          />
          Include closed
        </label>
        <button
          onClick={load}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
        >
          Refresh
        </button>
        {canCreate && (
          <button
            onClick={() => {
              resetForm();
              setFormError(null);
              setActionError(null);
              setOpenNew(true);
            }}
            className="ml-auto rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white hover:brightness-105"
          >
            + New MR
          </button>
        )}
        {canCreate && (
          <button
            onClick={() => navigate(role === "Operations" ? "/site/mrf-siv" : "/inventory/mrf-siv")}
            className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            New MRF → SIV flow
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-4 py-3">MR ID</th>
              <th className="px-4 py-3">Site</th>
              <th className="px-4 py-3">Requester</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Linked PR</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            )}
            {error && !loading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-rose-600">
                  {error}
                </td>
              </tr>
            )}
            {!loading && !error && filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No material requests found.
                </td>
              </tr>
            )}
            {!loading && !error &&
              filtered.map((mr) => {
                const latestPR = mr.purchaseRequisitions[0] ?? null;
                const isExpanded = expanded === mr.id;
                const awaitingAvailable =
                  mr.stage === "AwaitingLogistics" && (mr.triageNote?.startsWith("OK") ?? false);
                const isLogisticsRole = role === "LogisticsOfficer" || role === "LogisticsManager";
                const canEdit = role === "PlantManager" && EDITABLE_STAGES.has(mr.stage);
                return (
                  <Fragment key={mr.id}>
                    <tr className="border-t">
                      <td className="px-4 py-3 font-medium text-gray-900">
                        <button
                          onClick={() => setExpanded((prev) => (prev === mr.id ? null : mr.id))}
                          className="text-left hover:underline"
                        >
                          {mr.refNo}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{mr.site}</td>
                      <td className="px-4 py-3 text-gray-700">{mr.requester}</td>
                      <td className="px-4 py-3 text-gray-600">
                        {new Date(mr.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill text={STAGE_LABEL[mr.stage]} tone={STAGE_TONE[mr.stage]} />
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {latestPR ? (
                          <div>
                            <div className="font-medium">{latestPR.refNo}</div>
                            <div className="text-xs text-gray-500">{latestPR.stage}</div>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canTriage && mr.stage === "StoreReviewed" && (
                            TRIAGE_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                disabled={busyId === mr.id}
                                onClick={() => handleTriage(mr, opt.value)}
                                className="rounded-lg border px-2 py-1 text-xs hover:bg-gray-50"
                              >
                                {opt.label}
                              </button>
                            ))
                          )}
                          {isLogisticsRole && awaitingAvailable && (
                            <button
                              disabled={busyId === mr.id}
                              onClick={() => handleLogisticsIssue(mr.id)}
                              className="rounded-lg border border-emerald-200 px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"
                            >
                              Complete Issue
                            </button>
                          )}
                          {/* Initiate PR removed per requirements */}
                          {role === "PlantManager" && mr.stage === "AwaitingPlantApproval" && (
                            <button
                              disabled={busyId === mr.id}
                              onClick={() => handlePlantApprove(mr.id)}
                              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                            >
                              Approve Issue
                            </button>
                          )}
                          {canEdit && (
                            <button
                              disabled={busyId === mr.id}
                              onClick={() => startEdit(mr)}
                              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                            >
                              Edit
                            </button>
                          )}
                          {canCancel(mr) && mr.stage !== "Cancelled" && mr.stage !== "Completed" && (
                            <button
                              disabled={busyId === mr.id}
                              onClick={() => handleCancel(mr)}
                              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-gray-50">
                        <td colSpan={7} className="px-4 py-4">
                          <div className={`grid gap-4 ${role === "Operations" ? "" : "md:grid-cols-2"}`}>
                            <div>
                              <h3 className="mb-2 text-sm font-semibold text-gray-700">Items</h3>
                              <div className="overflow-auto rounded-lg border">
                                <table className="min-w-full text-xs">
                                  <thead className="bg-white text-gray-600">
                                    <tr>
                                      <th className="px-2 py-2 text-left">Item</th>
                                      <th className="px-2 py-2 text-left">Unit</th>
                                      <th className="px-2 py-2 text-right">Qty</th>
                                      <th className="px-2 py-2 text-left">Note</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {mr.items.map((item) => (
                                      <tr key={item.id} className="border-t">
                                        <td className="px-2 py-1">
                                          <div className="flex items-center gap-2">
                                            <span>{item.name}</span>
                                            {(item.inventoryItem?.isNew || item.inventoryItem?.status === "NEW") && (
                                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                                                New item
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="px-2 py-1">{item.unit}</td>
                                        <td className="px-2 py-1 text-right">{parseQuantity(item.quantity)}</td>
                                        <td className="px-2 py-1 text-gray-500">{item.note ?? ""}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                            {role !== "Operations" && (
                              <div>
                                <h3 className="mb-2 text-sm font-semibold text-gray-700">History</h3>
                                <ul className="space-y-2 text-xs text-gray-700">
                                  {mr.approvals.map((appr) => (
                                    <li key={appr.id} className="rounded-lg bg-white px-3 py-2 shadow-sm">
                                      <div className="flex items-center justify-between">
                                        <span className="font-medium">{appr.role}</span>
                                        <span className="text-gray-500">
                                          {new Date(appr.createdAt).toLocaleString()}
                                        </span>
                                      </div>
                                      <div className="text-gray-600">{appr.action}</div>
                                      <div className="text-gray-500">
                                        {appr.fromStage ? `${appr.fromStage} → ${appr.toStage}` : appr.toStage}
                                      </div>
                                      {appr.comment && (
                                        <div className="mt-1 text-gray-700">{appr.comment}</div>
                                      )}
                                    </li>
                                  ))}
                                  {!mr.approvals.length && (
                                    <li className="text-gray-500">No actions yet</li>
                                  )}
                                </ul>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!editModal}
        onClose={() => setEditModal(null)}
        title={editModal ? `Edit ${editModal.mr.refNo}` : "Edit Material Request"}
      >
        {editModal && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="block text-xs text-gray-500">Site</label>
                <input
                  value={editModal.site}
                  onChange={(e) => setEditModal((prev) => (prev ? { ...prev, site: e.target.value } : prev))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500">Requester</label>
                <input
                  value={editModal.requester}
                  onChange={(e) => setEditModal((prev) => (prev ? { ...prev, requester: e.target.value } : prev))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-gray-500">Purpose</label>
              <textarea
                value={editModal.purpose}
                onChange={(e) => setEditModal((prev) => (prev ? { ...prev, purpose: e.target.value } : prev))}
                rows={3}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-lg border p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Items</span>
                <button
                  onClick={addEditItem}
                  className="rounded-md border px-2 py-1 text-xs hover:bg-gray-50"
                >
                  + Add item
                </button>
              </div>
              <div className="space-y-2">
                {editModal.items.map((it) => (
                  <div key={it.key} className="grid grid-cols-12 gap-2">
                    <InventoryItemSelect
                      className="col-span-4"
                      value={it.name}
                      inventory={inventory}
                      allowCreateNew
                      onCreateNew={(label) => handleCreateInventoryForRow(it.key, label)}
                      onChange={(label, selected) => {
                        const patch: Partial<EditableItem> = {
                          name: label,
                          inventoryId: selected ? selected.id : null,
                          code: selected?.code ?? null,
                          inventoryStatus: selected?.status ?? null,
                          inventoryIsNew: selected?.isNew ?? null,
                        };
                        if (selected?.unitEn) {
                          patch.unit = selected.unitEn;
                        }
                        updateEditItem(it.key, patch);
                      }}
                    />
                    <input
                      type="number"
                      value={it.qty}
                      min={0.01}
                      step={0.01}
                      onChange={(e) => updateEditItem(it.key, { qty: Number(e.target.value) })}
                      className="col-span-2 rounded-lg border px-2 py-1 text-sm"
                    />
                    <select
                      value={it.unit}
                      onChange={(e) => updateEditItem(it.key, { unit: e.target.value })}
                      className="col-span-2 rounded-lg border px-2 py-1 text-sm bg-white"
                    >
                      <option value="">Select unit</option>
                      {UNIT_OPTIONS.map((opt) => (
                        <option key={opt.en} value={opt.en}>
                          {opt.en}
                        </option>
                      ))}
                      {it.unit && !UNIT_OPTIONS.some((opt) => opt.en === it.unit) && (
                        <option value={it.unit}>{it.unit}</option>
                      )}
                    </select>
                    <input
                      value={it.note ?? ""}
                      onChange={(e) => updateEditItem(it.key, { note: e.target.value })}
                      placeholder="Note"
                      className="col-span-3 rounded-lg border px-2 py-1 text-sm"
                    />
                    <button
                      onClick={() => removeEditItem(it.key)}
                      className="col-span-1 text-rose-500 hover:text-rose-600"
                      title="Remove"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {editModal.error && (
                <div className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-600">{editModal.error}</div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditModal(null)}
                className="rounded-lg border px-3 py-2 text-sm"
                disabled={editModal.saving}
              >
                Cancel
              </button>
              <button
                onClick={submitEdit}
                disabled={editModal.saving}
                className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white hover:brightness-105 disabled:opacity-60"
              >
                {editModal.saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!pendingInventoryCreate}
        onClose={cancelInventoryCreate}
        title={pendingInventoryCreate ? `Create inventory item “${pendingInventoryCreate.label}”` : "Create inventory item"}
      >
        {pendingInventoryCreate && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              No inventory item matched “{pendingInventoryCreate.label}”. Create it now and link it to this material request.
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="block text-xs text-gray-500">Unit</label>
                <select
                  value={newInventoryUnit}
                  onChange={(e) => setNewInventoryUnit(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  {UNIT_OPTIONS.map((opt) => (
                    <option key={opt.en} value={opt.en}>
                      {opt.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500">Category (optional)</label>
                <input
                  value={newInventoryCategory}
                  onChange={(e) => setNewInventoryCategory(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              The item will be tagged as <strong>New item</strong> until inventory updates its status.
            </div>
            {newInventoryError && (
              <div className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-600">{newInventoryError}</div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={cancelInventoryCreate}
                className="rounded-lg border px-3 py-2 text-sm"
                disabled={newInventorySaving}
              >
                Cancel
              </button>
              <button
                onClick={submitNewInventory}
                disabled={newInventorySaving}
                className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white hover:brightness-105 disabled:opacity-60"
              >
                {newInventorySaving ? "Creating…" : "Create & link"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={openNew} onClose={() => setOpenNew(false)} title="New Material Request">
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="block text-xs text-gray-500">Site</label>
              <input
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500">Requester</label>
              <input
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500">Purpose</label>
            <textarea
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              rows={3}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-lg border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Items</span>
              <button
                onClick={addItem}
                className="rounded-md border px-2 py-1 text-xs hover:bg-gray-50"
              >
                + Add item
              </button>
            </div>
            <div className="space-y-2">
              {items.map((it) => (
                <div key={it.id} className="grid grid-cols-12 gap-2">
                  <InventoryItemSelect
                    className="col-span-4"
                    value={it.name}
                    inventory={inventory}
                    onChange={(label, selected) => {
                      const patch: Partial<NewItem> = {
                        name: label,
                        inventoryId: selected ? selected.id : null,
                        code: selected?.code ?? null,
                      };
                      if (selected?.unitEn) {
                        patch.unit = selected.unitEn;
                      }
                      updateItem(it.id, patch);
                    }}
                  />
                  <input
                    type="number"
                    value={it.qty}
                    min={0.01}
                    step={0.01}
                    onChange={(e) => updateItem(it.id, { qty: Number(e.target.value) })}
                    className="col-span-2 rounded-lg border px-2 py-1 text-sm"
                  />
                  <select
                    value={it.unit}
                    onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                    className="col-span-2 rounded-lg border px-2 py-1 text-sm bg-white"
                  >
                    <option value="">Select unit</option>
                    {UNIT_OPTIONS.map((opt) => (
                      <option key={opt.en} value={opt.en}>
                        {opt.en}
                      </option>
                    ))}
                    {it.unit && !UNIT_OPTIONS.some((opt) => opt.en === it.unit) && (
                      <option value={it.unit}>{it.unit}</option>
                    )}
                  </select>
                  <input
                    value={it.note ?? ""}
                    onChange={(e) => updateItem(it.id, { note: e.target.value })}
                    placeholder="Note"
                    className="col-span-3 rounded-lg border px-2 py-1 text-sm"
                  />
                  <button
                    onClick={() => removeItem(it.id)}
                    className="col-span-1 text-rose-500 hover:text-rose-600"
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            {formError && (
              <div className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-600">{formError}</div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setOpenNew(false)}
              className="rounded-lg border px-3 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              onClick={submitNew}
              disabled={creating}
              className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white hover:brightness-105 disabled:opacity-60"
            >
              {creating ? "Saving…" : "Create"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!noteModal}
        onClose={() => setNoteModal(null)}
        title={noteModal ? `Store review (${noteModal.refNo})` : "Store review"}
      >
        {noteModal && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Add optional notes before marking this request as {noteModal.triage === "OK" ? "Available" : "Out of stock"}.
            </p>
            <textarea
              value={noteModal.comment}
              onChange={(e) => setNoteModal({ ...noteModal, comment: e.target.value })}
              rows={4}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              placeholder="Store notes (optional)"
              disabled={busyId === noteModal.mrId}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setNoteModal(null)}
                className="rounded-lg border px-3 py-2 text-sm"
                disabled={busyId === noteModal.mrId}
              >
                Cancel
              </button>
              <button
                onClick={submitTriageNote}
                disabled={busyId === noteModal.mrId}
                className="rounded-lg bg-[#357482] px-3 py-2 text-sm font-medium text-white hover:brightness-105 disabled:opacity-60"
              >
                {busyId === noteModal.mrId ? "Saving…" : "Submit"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!cancelModal}
        onClose={() => setCancelModal(null)}
        title={cancelModal ? `Cancel ${cancelModal.refNo}` : "Cancel request"}
      >
        {cancelModal && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Cancelling will stop the workflow for this material request. Add optional notes for the history log.
            </p>
            <textarea
              value={cancelModal.comment}
              onChange={(e) => setCancelModal({ ...cancelModal, comment: e.target.value })}
              rows={4}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              placeholder="Reason for cancellation (optional)"
              disabled={busyId === cancelModal.id}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCancelModal(null)}
                className="rounded-lg border px-3 py-2 text-sm"
                disabled={busyId === cancelModal.id}
              >
                Keep request
              </button>
              <button
                onClick={submitCancel}
                disabled={busyId === cancelModal.id}
                className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyId === cancelModal.id ? "Cancelling…" : "Cancel request"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!partialModal}
        onClose={() => setPartialModal(null)}
        title={partialModal ? `Issue Available Items (${partialModal.refNo})` : "Issue Available Items"}
      >
        {partialModal && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Select the items you can issue from stock. The remaining items will continue through procurement.
            </p>
            {partialModal.error && (
              <div className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-600">{partialModal.error}</div>
            )}
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {partialModal.items.map((item) => {
                const fulfillment = partialModal.fulfillment[item.id];
                const selected = fulfillment?.selected ?? false;
                const quantity = fulfillment?.quantity ?? 0;
                const requested = parseQuantity(item.quantity);
                const requestedNumber = Number(requested);
                const available = fulfillment?.available ?? null;
                const locked = fulfillment?.locked ?? false;
                const unableToIssue =
                  locked &&
                  typeof available === "number" &&
                  (available <= 0 || (Number.isFinite(requestedNumber) && requestedNumber > available));
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => togglePartialSelection(item.id)}
                        disabled={busyId === partialModal.mrId || unableToIssue}
                        className="mt-1"
                      />
                      <div className="flex-1 space-y-1">
                        <div className="font-medium text-gray-800">{item.name}</div>
                        <div className="text-xs text-gray-600">
                          Requested: {requested} {item.unit}
                        </div>
                        {!item.inventoryItemId && (
                          <div className="text-xs text-amber-600">Not linked to stock item</div>
                        )}
                        {locked && (
                          <div className="text-xs text-gray-600">
                            Stock available: {typeof available === "number" ? available : "—"} {item.unit}
                          </div>
                        )}
                        {unableToIssue && (
                          <div className="text-xs text-rose-600">
                            Not enough stock to fulfill this request.
                          </div>
                        )}
                        {item.note && (
                          <div className="text-xs text-gray-500">Note: {item.note}</div>
                        )}
                        <div className="flex items-center gap-2 pt-1 text-xs text-gray-600">
                          <span>Issue qty:</span>
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            disabled={!selected || busyId === partialModal.mrId || locked}
                            value={selected ? quantity : ""}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              updatePartialQuantity(item.id, Number.isFinite(next) ? next : 0);
                            }}
                            className="w-24 rounded border px-2 py-1 text-right"
                            readOnly={locked}
                          />
                          {Number.isFinite(requestedNumber) && requestedNumber > 0 && (
                            <span className="text-gray-400">/ {requestedNumber}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div>
              <label className="block text-xs text-gray-500">Notes for logistics (optional)</label>
              <textarea
                rows={3}
                value={partialModal.comment}
                onChange={(e) =>
                  setPartialModal((prev) =>
                    prev ? { ...prev, comment: e.target.value } : prev,
                  )
                }
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPartialModal(null)}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={submitPartialTriage}
                disabled={busyId === partialModal.mrId}
                className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-60"
              >
                Send update
              </button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  );
}

type InventoryItemSelectProps = {
  value: string;
  inventory: InventoryItem[];
  onChange: (label: string, selected?: InventoryItem) => void;
  className?: string;
  allowCreateNew?: boolean;
  onCreateNew?: (label: string) => Promise<InventoryItem | void>;
};

function InventoryItemSelect({ value, inventory, onChange, className, allowCreateNew, onCreateNew }: InventoryItemSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return inventory.slice(0, 12);
    return inventory
      .filter((item) => {
        const code = (item.code ?? "").toLowerCase();
        const am = item.nameAm.toLowerCase();
        const en = (item.nameEn ?? "").toLowerCase();
        return [code, am, en].some((field) => field.includes(needle));
      })
      .slice(0, 12);
  }, [inventory, query]);

  const handleCreate = async () => {
    if (!allowCreateNew || !onCreateNew || !query.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await onCreateNew(query.trim());
      if (created) {
        const label = formatInventoryLabel(created);
        setQuery(label);
        onChange(label, created);
        setOpen(false);
      }
    } catch (err: any) {
      setError(err?.message ?? "Failed to create inventory item");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={`${className ?? ""} relative`}>
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange(e.target.value || "", undefined);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // delay to allow option click
          setTimeout(() => setOpen(false), 120);
        }}
        placeholder="Material / Service"
        className="w-full rounded-lg border px-2 py-1 text-sm focus:ring-2 focus:ring-[#357482]/30 focus:border-[#357482]"
      />
      {open && (inventory.length > 0 || allowCreateNew) && (
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {error && <div className="px-3 py-2 text-xs text-rose-600">{error}</div>}
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-500">
              <div>No matches</div>
              {allowCreateNew && query.trim() && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleCreate}
                  className="mt-2 flex w-full items-center gap-2 rounded-md border border-dashed border-gray-200 px-2 py-1.5 text-left text-[11px] font-medium text-[#357482] hover:bg-gray-50"
                  disabled={creating}
                >
                  {creating ? "Creating…" : `+ Create new inventory item “${query.trim()}”`}
                </button>
              )}
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const label = formatInventoryLabel(item);
                  setQuery(label);
                  onChange(label, item);
                  setOpen(false);
                }}
                className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-xs hover:bg-gray-100"
              >
                <span className="flex items-center gap-2 font-medium text-gray-900">
                  <span>
                    {item.nameAm}
                    {item.nameEn ? ` — ${item.nameEn}` : ""}
                  </span>
                  {(item.isNew || item.status === "NEW") && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                      New
                    </span>
                  )}
                </span>
                <span className="text-[11px] uppercase tracking-wide text-gray-500">
                  {item.code ?? "No code"}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
