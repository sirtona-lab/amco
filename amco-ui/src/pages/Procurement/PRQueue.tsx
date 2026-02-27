// src/pages/Procurement/PRQueue.tsx
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE } from "../../lib/config";
import { authFetch } from "../../lib/http";
import { useAuth } from "../../context/AuthContext";
import Modal from "../../components/Modal";
import type { Role } from "../../workflow/types";
import { UNIT_OPTIONS } from "../../data/inventory-data";
import { listInventory, type InventoryItem, getInventoryItem } from "../../lib/inventory";
import { fetchNextPrReference } from "../../lib/prs";
import type { PRStage } from "../../lib/prs";

type Roles =
  | "StoreKeeper" | "LogisticsOfficer"
  | "DeputyCEO" | "CEO" | "FinanceBudget" | "FieldProcurement"
  | "FinancePayment" | "QualityAssurance" | "Operations"
  | "LogisticsManager" | "InventoryManager"
  | "OfficeManager";

type PrLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number;
  estimatedUnitPrice: number | null;
  estimatedTotalPrice: number | null;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  note: string | null;
  inventoryItemId?: string | null;
  inventoryItem?: {
    id?: string | null;
    code?: string | null;
    nameAm?: string | null;
    nameEn?: string | null;
  } | null;
};

type ReceiptStatus = "uploaded" | "pending" | "non_receipt";

type Approval = {
  id: string;
  role: Roles;
  action: "approve" | "reject";
  comment: string | null;
  fromStage: PRStage;
  toStage: PRStage;
  createdAt: string;
};

type PR = {
  id: string;
  refNo: string;
  prDate: string;
  purpose: string;
  stage: PRStage;
  site?: string | null;
  estSubtotal: number | null;
  actSubtotal: number | null;
  sivNo?: string | null;
  sivIssuedAt?: string | null;
  sivIssuedBy?: string | null;
  grnNo?: string | null;
  grnIssuedAt?: string | null;
  grnIssuedBy?: string | null;
  lines: PrLine[];
  approvals?: Approval[];
  paymentSlips?: Array<{
    id: string;
    prId: string;
    vendorId: string;
    vendor?: { id: string; name: string } | null;
    filename: string;
    original: string;
    mimeType: string;
    url: string;
    caption?: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
};

type LineForm = {
  id: string;
  isNew?: boolean;
  itemType: string;
  unit: string;
  quantity: string;
  estimatedUnitPrice: string;
  estimatedTotalPrice: string;
  actualUnitPrice: string;
  actualTotalPrice: string;
  note: string;
  condition: string;
  actualQty: string;
  receiptStatus: ReceiptStatus;
  receiptDueAt: string;
  financeReceiptNote: string;
  inventoryItemId: string | null;
  inventorySearch: string;
  inventoryItem?: {
    id?: string | null;
    code?: string | null;
    nameAm?: string | null;
    nameEn?: string | null;
  } | null;
};

const API = API_BASE;
const STAGE_ACCESS: Partial<Record<PRStage, Roles[]>> = {
  Draft: ["StoreKeeper"],
  OfficeProcurement: ["OfficeManager"],
  LogisticsManager: ["LogisticsManager", "LogisticsOfficer"],
  FinanceOfficer: ["FinanceBudget"],
  InventoryManager: ["InventoryManager"],
  StoreKeeper: ["StoreKeeper"],
  LogisticsOfficer: ["LogisticsManager", "LogisticsOfficer", "FinancePayment"],
  FinanceBudget: ["FinanceBudget", "FinancePayment"],
  DeputyCEO: ["DeputyCEO", "CEO"],
  CEO: ["CEO", "DeputyCEO"],
  FieldProcurement: ["FieldProcurement"],
  FinanceAdminReview: ["FinancePayment"],
  FinancePayment: ["FinanceBudget", "FinancePayment"],
  QualityAssurance: ["LogisticsManager"],
};

function canRoleApproveStage(stage: PRStage, role: string | null): boolean {
  if (!role) return false;
  return STAGE_ACCESS[stage]?.includes(role as Roles) ?? false;
}

const parseLineNote = (note?: string | null): {
  vendorId?: string;
  vendor?: string;
  vendorBank?: string;
  vendorAccount?: string;
  receiptRef?: string;
  comment?: string;
  receiptUrl?: string;
  receiptFilename?: string;
  condition?: string;
  actualQty?: number;
  receiptStatus?: ReceiptStatus;
  receiptDueAt?: string;
  financeReceiptNote?: string;
} => {
  if (!note) return {};
  try {
    const parsed = JSON.parse(note);
    if (parsed && typeof parsed === "object") {
      const meta: Record<string, string> = {};
      if (typeof parsed.vendorId === "string") meta.vendorId = parsed.vendorId;
      if (typeof parsed.vendor === "string") meta.vendor = parsed.vendor;
      if (typeof parsed.vendorBank === "string") meta.vendorBank = parsed.vendorBank;
      if (typeof parsed.vendorAccount === "string") meta.vendorAccount = parsed.vendorAccount;
      if (typeof parsed.receiptRef === "string") meta.receiptRef = parsed.receiptRef;
      if (typeof parsed.comment === "string") meta.comment = parsed.comment;
      if (typeof parsed.receiptUrl === "string") meta.receiptUrl = parsed.receiptUrl;
      if (typeof parsed.receiptFilename === "string") meta.receiptFilename = parsed.receiptFilename;
      if (typeof parsed.condition === "string") meta.condition = parsed.condition;
      if (typeof parsed.actualQty === "number" && Number.isFinite(parsed.actualQty)) {
        (meta as any).actualQty = parsed.actualQty;
      } else if (typeof parsed.actualQty === "string") {
        const qtyNum = Number(parsed.actualQty);
        if (Number.isFinite(qtyNum)) (meta as any).actualQty = qtyNum;
      }
      if (typeof parsed.receiptStatus === "string") {
        const status = parsed.receiptStatus as ReceiptStatus;
        if (["uploaded", "pending", "non_receipt"].includes(status)) {
          (meta as any).receiptStatus = status;
        }
      }
      if (typeof parsed.receiptDueAt === "string") {
        (meta as any).receiptDueAt = parsed.receiptDueAt;
      }
      if (typeof parsed.financeReceiptNote === "string") {
        (meta as any).financeReceiptNote = parsed.financeReceiptNote;
      }
      if (typeof (parsed as any).rejectedQty === "number" && Number.isFinite((parsed as any).rejectedQty)) {
        (meta as any).rejectedQty = (parsed as any).rejectedQty;
      }
      return meta;
    }
  } catch (_err) {
    // treat as plain comment below
  }
  return { comment: note ?? undefined };
};

type LineMeta = ReturnType<typeof parseLineNote>;

const serializeLineMeta = (meta: LineMeta): string | null => {
  const cleaned: Record<string, string> = {};
  if (meta.vendorId?.trim()) cleaned.vendorId = meta.vendorId.trim();
  if (meta.vendor?.trim()) cleaned.vendor = meta.vendor.trim();
  if (meta.vendorBank?.trim()) cleaned.vendorBank = meta.vendorBank.trim();
  if (meta.vendorAccount?.trim()) cleaned.vendorAccount = meta.vendorAccount.trim();
  if (meta.receiptRef?.trim()) cleaned.receiptRef = meta.receiptRef.trim();
  if (meta.comment?.trim()) cleaned.comment = meta.comment.trim();
  if (meta.receiptUrl) cleaned.receiptUrl = meta.receiptUrl;
  if (meta.receiptFilename) cleaned.receiptFilename = meta.receiptFilename;
  if (meta.condition?.trim()) cleaned.condition = meta.condition.trim();
  if (typeof meta.actualQty === "number" && Number.isFinite(meta.actualQty)) {
    cleaned.actualQty = meta.actualQty.toString();
  }
  if (meta.receiptStatus) cleaned.receiptStatus = meta.receiptStatus;
  if (meta.receiptDueAt?.trim()) cleaned.receiptDueAt = meta.receiptDueAt.trim();
  if (meta.financeReceiptNote?.trim()) cleaned.financeReceiptNote = meta.financeReceiptNote.trim();
  if (typeof (meta as any).rejectedQty === "number" && Number.isFinite((meta as any).rejectedQty)) {
    cleaned.rejectedQty = (meta as any).rejectedQty.toString();
  }
  if ((meta as any).rejectedStatus) cleaned.rejectedStatus = (meta as any).rejectedStatus;
  return Object.keys(cleaned).length ? JSON.stringify(cleaned) : null;
};

const CONDITION_OPTIONS = [
  { value: "Pending", label: "Pending" },
  { value: "ReadyForStore", label: "Ready for Store" },
  { value: "ReturnToField", label: "Return to Field Procurement" },
  { value: "Rejected", label: "Rejected" },
];

const CONDITION_CLASSES: Record<string, string> = {
  Pending: "bg-gray-200 text-gray-700",
  ReadyForStore: "bg-emerald-100 text-emerald-700",
  ReturnToField: "bg-amber-100 text-amber-700",
  Rejected: "bg-rose-100 text-rose-700",
};

const getConditionLabel = (value: string) =>
  CONDITION_OPTIONS.find((opt) => opt.value === value)?.label ?? value;

const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  uploaded: "Receipt uploaded",
  pending: "Receipt pending",
  non_receipt: "Non-receipt item",
};

const RECEIPT_STATUS_CLASSES: Record<ReceiptStatus, string> = {
  uploaded: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  non_receipt: "bg-slate-200 text-slate-700",
};

const describeFollowUp = (status: ReceiptStatus, dueAt?: string) => {
  if (status !== "pending") return null;
  if (!dueAt) return { text: "Follow-up date not set", tone: "text-amber-600" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueAt);
  const overdue = due < today;
  return {
    text: `${overdue ? "Overdue since" : "Follow up by"} ${due.toLocaleDateString()}`,
    tone: overdue ? "text-rose-600" : "text-amber-600",
  };
};

const toInputValue = (value: unknown) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    const maybeDecimal = (value as any).toString?.();
    if (typeof maybeDecimal === "string") {
      const parsed = Number(maybeDecimal);
      if (Number.isFinite(parsed)) return String(parsed);
      return maybeDecimal.trim();
    }
  }
  return "";
};

const toNumberValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const str = toInputValue(value);
  if (!str) return null;
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
};

const buildLineForm = (pr: PR): LineForm[] =>
  pr.lines.map((line) => {
    const meta = parseLineNote(line.note);
    return {
      id: line.id,
      itemType: line.itemType,
      unit: line.unit,
      quantity: toInputValue(line.quantity),
      estimatedUnitPrice: toInputValue(line.estimatedUnitPrice),
      estimatedTotalPrice: toInputValue(line.estimatedTotalPrice),
      actualUnitPrice: toInputValue(line.actualUnitPrice),
      actualTotalPrice: toInputValue(line.actualTotalPrice),
      note: line.note ?? "",
      condition: meta.condition ?? "Pending",
      actualQty: meta.actualQty != null ? String(meta.actualQty) : "",
      receiptStatus: meta.receiptStatus ?? (meta.receiptUrl ? "uploaded" : "pending"),
      receiptDueAt: meta.receiptDueAt ?? "",
      financeReceiptNote: meta.financeReceiptNote ?? "",
      inventoryItemId: line.inventoryItemId ?? line.inventoryItem?.id ?? null,
      inventorySearch: line.inventoryItem?.code
        ? `${line.inventoryItem.code} — ${line.itemType}`
        : line.itemType,
      inventoryItem: line.inventoryItem ?? null,
    };
  });

const makeEditableLine = (): LineForm => {
  const tempId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: `new-${tempId}`,
    isNew: true,
    itemType: "",
    unit: "pcs",
    quantity: "",
    estimatedUnitPrice: "",
    estimatedTotalPrice: "",
    actualUnitPrice: "",
    actualTotalPrice: "",
    note: "",
    condition: "Pending",
    actualQty: "",
    receiptStatus: "pending",
    receiptDueAt: "",
    financeReceiptNote: "",
    inventoryItemId: null,
    inventorySearch: "",
    inventoryItem: null,
  };
};

const toNullableNumber = (value: string | number): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
};

const calcSubtotal = (lines: Array<Record<string, any>>, key: "estimatedTotalPrice" | "actualTotalPrice") =>
  lines.reduce((sum, line) => {
    const val = toNullableNumber(line[key]);
    return sum + (val ?? 0);
  }, 0);

const formatCurrencyDisplay = (value: string | number | null | undefined) => {
  let num: number | null = null;
  if (typeof value === "number") {
    num = Number.isFinite(value) ? value : null;
  } else if (typeof value === "string") {
    num = toNullableNumber(value);
  }
  return num === null ? "-" : num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const resolveFileUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;
  if (/^https?:/i.test(path)) return path;
  const base = API.replace(/\/api\/?$/, "").replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
};

const formatMoneyValue = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "-";

const deriveActualTotal = (line: { actualTotalPrice?: any; actualUnitPrice?: any; quantity?: any; note?: string | null }) => {
  const direct = toNullableNumber(line.actualTotalPrice);
  if (direct != null) return direct;
  const metaQty = parseLineNote(line.note).actualQty;
  const qty = metaQty != null ? metaQty : toNullableNumber(line.quantity);
  const unit = toNullableNumber(line.actualUnitPrice);
  if (qty != null && unit != null) {
    return qty * unit;
  }
  return null;
};

const deriveActualSubtotal = (pr: { actSubtotal?: number | null; lines?: Array<Record<string, any>> }) => {
  if (typeof pr.actSubtotal === "number" && Number.isFinite(pr.actSubtotal)) {
    return pr.actSubtotal;
  }
  if (!Array.isArray(pr.lines)) return null;
  let sum = 0;
  let hasValue = false;
  for (const line of pr.lines) {
    const val = deriveActualTotal(line);
    if (val != null) {
      sum += val;
      hasValue = true;
    }
  }
  return hasValue ? sum : null;
};

const computeActualQuantity = (
  actualQtyField: string | number | null | undefined,
  actualUnit: any,
  actualTotal: any,
) => {
  if (typeof actualQtyField === "string" && actualQtyField.trim()) {
    const parsed = Number(actualQtyField);
    if (Number.isFinite(parsed)) return roundToTwo(parsed);
  }
  if (typeof actualQtyField === "number" && Number.isFinite(actualQtyField)) {
    return roundToTwo(actualQtyField);
  }
  const unit = toNullableNumber(actualUnit);
  const total = toNullableNumber(actualTotal);
  if (unit && total) {
    const qty = unit === 0 ? null : total / unit;
    if (qty != null && Number.isFinite(qty)) return roundToTwo(qty);
  }
  return null;
};

const derivePersistedActualQty = (line: PrLine) => {
  const meta = parseLineNote(line.note);
  if (typeof meta.actualQty === "number" && Number.isFinite(meta.actualQty)) {
    return meta.actualQty;
  }
  return computeActualQuantity(null, line.actualUnitPrice, line.actualTotalPrice);
};

const roundToTwo = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const moneyEquals = (a: number | null, b: number | null) => {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) < 0.005;
};
const parseMoneyInput = (value: string) => {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return roundToTwo(num);
};
const hasMoneyInput = (value?: string | null) => Boolean(value && value.trim().length);

const STAGE_COLORS: Record<PRStage, string> = {
  Draft: "bg-gray-100 text-gray-700",
  OfficeProcurement: "bg-indigo-100 text-indigo-700",
  LogisticsManager: "bg-blue-100 text-blue-700",
  FinanceOfficer: "bg-cyan-100 text-cyan-700",
  InventoryManager: "bg-emerald-100 text-emerald-700",
  StoreKeeper: "bg-sky-100 text-sky-700",
  LogisticsOfficer: "bg-sky-100 text-sky-700",
  FinanceBudget: "bg-teal-100 text-teal-700",
  DeputyCEO: "bg-orange-100 text-orange-700",
  CEO: "bg-purple-100 text-purple-700",
  FieldProcurement: "bg-emerald-100 text-emerald-700",
  FinanceAdminReview: "bg-cyan-100 text-cyan-700",
  FinancePayment: "bg-teal-100 text-teal-700",
  QualityAssurance: "bg-lime-100 text-lime-700",
  GRN_Inventory: "bg-green-100 text-green-700",
  Rejected: "bg-rose-100 text-rose-700",
  ApprovedDone: "bg-green-100 text-green-700",
};

const STAGE_LABEL: Record<PRStage, string> = {
  Draft: "Draft",
  OfficeProcurement: "Office Procurement",
  LogisticsManager: "Logistics Manager",
  FinanceOfficer: "Finance Officer",
  InventoryManager: "Inventory",
  StoreKeeper: "Inventory",
  LogisticsOfficer: "Logistics Officer",
  FinanceBudget: "Finance Officer",
  DeputyCEO: "Deputy CEO",
  CEO: "CEO",
  FieldProcurement: "Field Procurement",
  FinanceAdminReview: "Finance & Admin",
  FinancePayment: "Finance Officer",
  QualityAssurance: "Logistics Manager",
  GRN_Inventory: "GRN / Inventory",
  Rejected: "Rejected",
  ApprovedDone: "Completed",
};

function StagePill({ stage }: { stage: PRStage }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_COLORS[stage]}`}>
      {STAGE_LABEL[stage] ?? stage}
    </span>
  );
}

type PRQueueProps = {
  initialTab?: "my" | "all";
  initialStage?: PRStage | "";
  hideTabSwitch?: boolean;
  header?: string;
  description?: string;
  stageLocked?: boolean;
  allowCreate?: boolean;
};

type LineDraft = {
  id: string;
  itemType: string;
  inventoryItemId: string | null;
  inventorySearch: string;
  unit: string;
  quantity: string;
  estimatedUnitPrice: string;
  estimatedTotalPrice: string;
  note: string;
};

const INVENTORY_CREATE_ROLES: Role[] = ["InventoryManager", "StoreKeeper", "OfficeManager"];

const makeLineDraft = (): LineDraft => ({
  id:
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10),
  itemType: "",
  inventoryItemId: null,
  inventorySearch: "",
  unit: UNIT_OPTIONS[0]?.en ?? "pcs",
  quantity: "1",
  estimatedUnitPrice: "",
  estimatedTotalPrice: "",
  note: "",
});

const todayInputValue = () => new Date().toISOString().slice(0, 10);

const formatRefNo = (dateIso: string, seq: number = 1) => {
  const normalizedDate = dateIso ? dateIso.replace(/-/g, "") : "";
  const normalizedSeq = Number.isFinite(seq) && seq > 0 ? String(seq).padStart(3, "0") : "001";
  return `PR-${normalizedDate}-${normalizedSeq}`;
};

const parseNumberOrNull = (value: string) => {
  if (!value || !value.trim()) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

export default function PRQueue({
  initialTab = "my",
  initialStage = "",
  hideTabSwitch = false,
  header,
  description,
  stageLocked,
  allowCreate = false,
}: PRQueueProps = {}) {
  const { role } = useAuth();
  const [tab, setTab] = useState<"my" | "all">(initialTab);
  const [loading, setLoading] = useState(false);
  const [prs, setPRs] = useState<PR[]>([]);
  const [q, setQ] = useState("");
  const [stageFilter, setStageFilter] = useState<PRStage | "">(initialStage);
  const [siteFilter, setSiteFilter] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stageFilterLocked = stageLocked ?? Boolean(initialStage);
  const [openCreate, setOpenCreate] = useState(false);
  const [createDate, setCreateDate] = useState(() => todayInputValue());
  const [createRefNo, setCreateRefNo] = useState(() => formatRefNo(todayInputValue(), 1));
  const [createPurpose, setCreatePurpose] = useState("");
  const [createLines, setCreateLines] = useState<LineDraft[]>([makeLineDraft()]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createRefLoading, setCreateRefLoading] = useState(false);
  const [createRefFetchError, setCreateRefFetchError] = useState<string | null>(null);
  const refFetchId = useRef(0);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const inventoryDetailCache = useRef<Record<string, InventoryItem>>({});

  const canCreateNew = allowCreate && !!role && INVENTORY_CREATE_ROLES.includes(role);

  const inventoryOptions = useMemo(() => {
    const isOfficeManager = role === "OfficeManager";
    const filtered = isOfficeManager
      ? inventoryItems.filter((item) => {
          const locEnum = item.locationEnum ?? null;
          const locText = item.location?.toLowerCase();
          return locEnum === "OFFICE" || locText === "office";
        })
      : inventoryItems;
    return filtered.map((item) => {
      const readableName = item.nameEn?.trim() || item.nameAm?.trim() || item.code || "Unnamed item";
      const labelParts = [item.code?.trim(), readableName].filter(Boolean);
      const label = labelParts.join(" — ") || readableName;
      return {
        id: item.id,
        label,
      };
    });
  }, [inventoryItems, role]);

  const filtered = useMemo(() => {
    return prs
      .filter(p => (q ? (p.refNo + " " + p.purpose).toLowerCase().includes(q.toLowerCase()) : true))
      .filter(p => (stageFilter ? p.stage === stageFilter : true))
      .filter(p => (siteFilter ? (p.site || "").toLowerCase().includes(siteFilter.toLowerCase()) : true))
      .filter((p) => {
        if (role === "FieldProcurement" && (p.stage === "ApprovedDone" || p.stage === "GRN_Inventory")) {
          return false;
        }
        return true;
      });
  }, [prs, q, stageFilter, siteFilter, role]);
  const refreshRefNumber = useCallback(
    async (date: string) => {
      if (!date) return;
      const runId = ++refFetchId.current;
      setCreateRefLoading(true);
      setCreateRefFetchError(null);
      try {
        const ref = await fetchNextPrReference(date);
        if (refFetchId.current === runId) {
          setCreateRefNo(ref);
        }
      } catch (err: any) {
        if (refFetchId.current === runId) {
          setCreateRefFetchError(err?.message || "Failed to fetch reference number");
          setCreateRefNo(formatRefNo(date));
        }
      } finally {
        if (refFetchId.current === runId) {
          setCreateRefLoading(false);
        }
      }
    },
    [],
  );

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const r = await authFetch(`${API}/prs${tab === "my" ? "/my-queue" : ""}`);
      if (!r.ok) throw new Error(await r.text());
      const data: PR[] = await r.json();
      setPRs(data);
    } catch (e: any) {
      setErr(e.message || "Failed to load PRs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const fetchInventoryItems = useCallback(async () => {
    try {
      setInventoryLoading(true);
      setInventoryError(null);
      const list = await listInventory();
      setInventoryItems(list);
    } catch (err: any) {
      setInventoryError(err?.message || "Failed to load inventory items");
    } finally {
      setInventoryLoading(false);
    }
  }, []);

  const fetchInventoryDetail = useCallback(async (inventoryId: string) => {
    if (inventoryDetailCache.current[inventoryId]) {
      return inventoryDetailCache.current[inventoryId];
    }
    const detail = await getInventoryItem(inventoryId);
    inventoryDetailCache.current[inventoryId] = detail;
    return detail;
  }, []);

  useEffect(() => {
    if (!openCreate) return;
    if (inventoryItems.length > 0 || inventoryLoading) return;
    fetchInventoryItems();
  }, [openCreate, inventoryItems.length, inventoryLoading, fetchInventoryItems]);

  useEffect(() => {
    if (!openCreate) return;
    refreshRefNumber(createDate);
  }, [openCreate, createDate, refreshRefNumber]);

  const resetCreateForm = ({ resetDate }: { resetDate?: boolean } = {}) => {
    if (resetDate) {
      const today = todayInputValue();
      setCreateDate(today);
      setCreateRefNo(formatRefNo(today));
    } else {
      setCreateRefNo(formatRefNo(createDate));
    }
    setCreateRefFetchError(null);
    setCreatePurpose("");
    setCreateLines([makeLineDraft()]);
    setCreateError(null);
  };

  const [activeSuggestion, setActiveSuggestion] = useState<string | null>(null);

const handleInventorySelect = useCallback(
  (lineId: string, inventoryId: string) => {
      if (!inventoryId) {
        setCreateLines((prev) =>
          prev.map((line) =>
            line.id === lineId
              ? { ...line, inventoryItemId: null, itemType: "", inventorySearch: "", estimatedUnitPrice: "", estimatedTotalPrice: "" }
              : line,
          ),
        );
        setActiveSuggestion(null);
        return;
      }

      fetchInventoryDetail(inventoryId)
        .then((detail) => {
          const resolvedName = detail.nameEn?.trim() || detail.nameAm || detail.code || "";
          const resolvedUnit = detail.unitEn || detail.unitAm || "pcs";
          const labelParts = [detail.code?.trim(), resolvedName].filter(Boolean);
          const estimatedSource =
            detail.latestPricing?.estimatedUnitPrice ?? detail.lastPurchasePrice ?? null;
          setCreateLines((prev) =>
            prev.map((line) => {
              if (line.id !== lineId) return line;
              const quantityNumber = Number(line.quantity);
              const estimatedUnitPrice = estimatedSource != null ? estimatedSource.toFixed(2) : "";
              const estimatedTotalPrice =
                estimatedSource != null && Number.isFinite(quantityNumber)
                  ? roundToTwo(estimatedSource * quantityNumber).toFixed(2)
                  : "";
              return {
                ...line,
                inventoryItemId: inventoryId,
                itemType: resolvedName,
                unit: resolvedUnit,
                inventorySearch: labelParts.join(" — ") || resolvedName,
                estimatedUnitPrice,
                estimatedTotalPrice,
              };
            }),
          );
          setActiveSuggestion(null);
        })
        .catch((err: any) => {
          setInventoryError(err?.message || "Failed to load inventory item");
        });
  },
  [fetchInventoryDetail],
);

  const updateCreateLine = (id: string, patch: Partial<LineDraft>) => {
    setCreateLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        const next: LineDraft = { ...line, ...patch };
        const qty = Number(next.quantity);
        if (patch.estimatedUnitPrice !== undefined) {
          const estUnit = Number(next.estimatedUnitPrice);
          if (Number.isFinite(qty) && Number.isFinite(estUnit)) {
            next.estimatedTotalPrice = roundToTwo(estUnit * qty).toFixed(2);
          }
        }
        if (patch.quantity !== undefined) {
          const estUnit = Number(next.estimatedUnitPrice);
          if (Number.isFinite(qty) && Number.isFinite(estUnit)) {
            next.estimatedTotalPrice = roundToTwo(estUnit * qty).toFixed(2);
          }
        }
        return next;
      }),
    );
  };

  const handleInventorySearchChange = (id: string, value: string) => {
    setCreateLines((prev) =>
      prev.map((line) =>
        line.id === id
          ? {
              ...line,
              inventorySearch: value,
              inventoryItemId: null,
              itemType: "",
              estimatedUnitPrice: "",
              estimatedTotalPrice: "",
            }
          : line,
      ),
    );
  };

  const removeCreateLine = (id: string) => {
    setCreateLines((prev) => (prev.length <= 1 ? prev : prev.filter((line) => line.id !== id)));
  };

  const addCreateLine = () => setCreateLines((prev) => [...prev, makeLineDraft()]);

  const createFormValid =
    !!createRefNo.trim() &&
    !!createPurpose.trim() &&
    !!createDate &&
    createLines.length > 0 &&
    createLines.every((line) => {
      const qty = Number(line.quantity);
      return line.inventoryItemId && line.itemType.trim() && line.unit.trim() && Number.isFinite(qty) && qty > 0;
    });

  const submitCreate = async () => {
    if (!createFormValid) {
      setCreateError("Please complete the required fields for this purchase request.");
      return;
    }
    const payload = {
      refNo: createRefNo.trim() || undefined,
      prDate: new Date(createDate).toISOString(),
      purpose: createPurpose.trim(),
      lines: createLines.map((line) => ({
        inventoryItemId: line.inventoryItemId ?? undefined,
        itemType: line.itemType.trim(),
        unit: line.unit.trim(),
        quantity: Number(line.quantity),
        estimatedUnitPrice: parseNumberOrNull(line.estimatedUnitPrice),
        note: line.note.trim() ? line.note.trim() : undefined,
      })),
    };
    setCreating(true);
    setCreateError(null);
    try {
      const res = await authFetch(`${API}/prs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      await load();
      setOpenCreate(false);
      setCreatePurpose("");
      setCreateLines([makeLineDraft()]);
      setCreateError(null);
    } catch (e: any) {
      setCreateError(e?.message || "Failed to create purchase request");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 py-8">
      <div className="w-full max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{header ?? "Purchase Requisition"}</h1>
          {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreateNew && (
            <button
              onClick={() => {
                resetCreateForm();
                setOpenCreate(true);
              }}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black shadow-sm hover:brightness-110"
            >
              New Purchase Request
            </button>
          )}
          {!hideTabSwitch && (
            <div className="flex gap-2">
              <button
                onClick={() => setTab("my")}
                className={`px-3 py-1.5 rounded-xl text-sm ${tab === "my" ? "bg-gray-900 text-white" : "bg-gray-100"}`}
              >
                My Queue
              </button>
              <button
                onClick={() => setTab("all")}
                className={`px-3 py-1.5 rounded-xl text-sm ${tab === "all" ? "bg-gray-900 text-white" : "bg-gray-100"}`}
              >
                All PRs
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          placeholder="Search ref or purpose…"
          className="rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-900/20"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="rounded-xl border border-gray-300 px-3 py-2"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as any)}
          disabled={stageFilterLocked}
        >
          <option value="">All stages</option>
          {Object.keys(STAGE_COLORS).map((s) => (
            <option key={s} value={s}>{STAGE_LABEL[s as PRStage] ?? s}</option>
          ))}
        </select>
        <input
          placeholder="Filter by site…"
          className="rounded-xl border border-gray-300 px-3 py-2"
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
        />
        <div className="flex items-center gap-2">
          <button onClick={load} className="px-3 py-2 rounded-xl bg-gray-900 text-white w-full">Refresh</button>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white">
        <div className="hidden grid-cols-12 bg-gray-50 px-4 py-2 text-sm font-medium text-gray-600 sm:grid">
          <div className="col-span-2">Ref No</div>
          <div className="col-span-2">Date</div>
          <div className="col-span-4">Purpose</div>
          <div className="col-span-2">Stage</div>
          <div className="col-span-2 pr-1 text-right">Subtotal (Est. / Act.)</div>
        </div>

        {loading && <div className="p-6 text-sm text-gray-500">Loading…</div>}
        {err && <div className="p-6 text-sm text-rose-600">{err}</div>}
        {!loading && !err && filtered.length === 0 && (
          <div className="p-6 text-sm text-gray-500">No PRs found.</div>
        )}

        <ul className="divide-y divide-gray-200">
          {filtered.map((p) => {
            const latestAction = (p.approvals || []).slice(-1)[0]?.action;
            const isRejected = latestAction === "reject";
            return (
              <li key={p.id} className="px-4">
                <button
                  onClick={() => setOpenId(openId === p.id ? null : p.id)}
                  className="grid w-full grid-cols-2 items-center gap-2 py-3 text-left hover:bg-gray-50 sm:grid-cols-12"
                >
                  <div className="col-span-1 font-semibold text-slate-900 sm:col-span-2">
                    <div className="flex items-center gap-2">
                      <span>{p.refNo}</span>
                      {isRejected && (
                        <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                          Rejected
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="hidden text-sm text-slate-600 sm:col-span-2 sm:block">
                    {new Date(p.prDate).toLocaleDateString()}
                  </div>
                  <div className="hidden truncate text-sm text-slate-600 sm:col-span-4 sm:block">{p.purpose}</div>
                  <div className="col-span-2 flex justify-end sm:col-span-2 sm:justify-start">
                    <StagePill stage={p.stage} />
                  </div>
                  <div className="hidden text-right text-sm text-slate-700 sm:col-span-2 sm:block sm:pr-1">
                    <div>Est: {formatMoneyValue(p.estSubtotal)}</div>
                    <div className="text-xs text-slate-500">
                      Act: {formatMoneyValue(deriveActualSubtotal(p) ?? p.actSubtotal)}
                    </div>
                  </div>
                  <div className="col-span-2 flex justify-between text-xs text-slate-600 sm:hidden">
                    <span>Est: {formatMoneyValue(p.estSubtotal)}</span>
                    <span>Act: {formatMoneyValue(deriveActualSubtotal(p) ?? p.actSubtotal)}</span>
                  </div>
                </button>
                {openId === p.id && (
                  <DetailPanel
                    pr={{ ...p, approvals: p.approvals || [] }}
                    currentRole={role}
                    onClose={() => setOpenId(null)}
                    onChanged={load}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <Modal
        open={openCreate}
        onClose={() => {
          if (!creating) setOpenCreate(false);
        }}
        title="New Purchase Request"
        footer={
          <div className="flex w-full justify-between gap-3">
            <button
              onClick={() => {
                if (!creating) setOpenCreate(false);
              }}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
              disabled={creating}
            >
              Cancel
            </button>
            <button
              onClick={submitCreate}
              className="rounded-lg bg-[#0f2f48] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              disabled={creating || !createFormValid}
            >
              {creating ? "Creating…" : "Create"}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Inventory can now raise a purchase request directly. Once created it will sit at the Store Keeper
            stage so the standard approval path (Logistics → Plant → Procurement, etc.) continues unchanged.
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">
              Reference *
              <div className="mt-1 space-y-1">
                <input
                  value={createRefNo}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
                />
                {createRefLoading && (
                  <p className="text-xs text-gray-500">Generating next reference…</p>
                )}
                {createRefFetchError && (
                  <p className="text-xs text-rose-600">{createRefFetchError}</p>
                )}
              </div>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Request date *
              <input
                type="date"
                value={createDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setCreateDate(nextDate);
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="md:col-span-2 text-sm font-medium text-gray-700">
              Purpose / justification *
              <textarea
                value={createPurpose}
                onChange={(e) => setCreatePurpose(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="Briefly describe why this purchase is needed"
              />
            </label>
          </div>

          <div className="rounded-xl border border-gray-200">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-gray-800">Items</h3>
              <button
                type="button"
                onClick={addCreateLine}
                className="rounded-lg border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                + Add item
              </button>
            </div>
            {inventoryLoading && (
              <div className="px-4 pt-3 text-xs text-gray-500">Loading inventory items…</div>
            )}
            {inventoryError && (
              <div className="px-4 pt-3 text-xs text-rose-600 flex items-center gap-2">
                {inventoryError}
                <button
                  type="button"
                  onClick={fetchInventoryItems}
                  className="text-xs font-semibold text-rose-600 underline"
                >
                  Retry
                </button>
              </div>
            )}
            <div className="max-h-[320px] space-y-3 overflow-y-auto px-4 py-3 text-sm">
              {createLines.map((line, idx) => (
                <div key={line.id} className="rounded-lg border border-gray-100 p-3 shadow-sm">
                  <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-wide text-gray-500">
                    <span>Item {idx + 1}</span>
                    {createLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCreateLine(line.id)}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <label className="text-[13px] text-gray-700">
                      Inventory item *
                      <div className="relative mt-1">
                        <input
                          value={line.inventorySearch}
                          onChange={(e) => handleInventorySearchChange(line.id, e.target.value)}
                          onFocus={() => setActiveSuggestion(line.id)}
                          onBlur={() => setActiveSuggestion(null)}
                          placeholder={inventoryLoading ? "Loading items…" : "Search inventory in English…"}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          disabled={inventoryLoading && !inventoryOptions.length}
                        />
                        {activeSuggestion === line.id && (
                          <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                            {(() => {
                              const term = line.inventorySearch.trim().toLowerCase();
                              const matches = inventoryOptions
                                .filter((opt) => opt.label.toLowerCase().includes(term))
                                .slice(0, 10);
                              if (!matches.length) {
                                return (
                                  <div className="px-3 py-2 text-xs text-gray-500">
                                    {inventoryLoading ? "Loading items…" : "No matches"}
                                  </div>
                                );
                              }
                              return matches.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  className="block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleInventorySelect(line.id, opt.id);
                                  }}
                                >
                                  <span className="truncate">{opt.label}</span>
                                </button>
                              ));
                            })()}
                          </div>
                        )}
                      </div>
                      {line.itemType && (
                        <p className="mt-1 text-xs text-gray-500">
                          Selected: <span className="font-medium text-gray-700">{line.itemType}</span>
                        </p>
                      )}
                    </label>
                    <label className="text-[13px] text-gray-700">
                      Unit *
                      <select
                        value={line.unit}
                        onChange={(e) => updateCreateLine(line.id, { unit: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                      >
                        {UNIT_OPTIONS.map((opt) => (
                          <option key={opt.en} value={opt.en}>
                            {opt.en} ({opt.am})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[13px] text-gray-700">
                      Quantity *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => updateCreateLine(line.id, { quantity: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="text-[13px] text-gray-700">
                      Est. unit price
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.estimatedUnitPrice}
                        readOnly
                        className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-700"
                        placeholder="Auto-filled"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Pulled automatically from the latest estimate for this item.
                      </p>
                    </label>
                    <label className="text-[13px] text-gray-700 md:col-span-2">
                      Notes
                      <textarea
                        rows={2}
                        value={line.note}
                        onChange={(e) => updateCreateLine(line.id, { note: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Any vendor preference or spec details"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {createError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {createError}
            </div>
          )}
        </div>
      </Modal>
      </div>
    </div>
  );
}

function DetailPanel({
  pr,
  currentRole,
  onClose,
  onChanged,
}: {
  pr: PR;
  currentRole: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [removedLineIds, setRemovedLineIds] = useState<string[]>([]);
  const formatDateTime = (value?: string | null) =>
    value ? new Date(value).toLocaleString() : null;
  const sivIssuedAt = formatDateTime(pr.sivIssuedAt);
  const grnIssuedAt = formatDateTime(pr.grnIssuedAt);

  const completed = pr.stage === "ApprovedDone" || pr.stage === "GRN_Inventory";
  const approvalsReadOnly = completed;
  const isLogisticsStageOwner =
    ["LogisticsOfficer", "LogisticsManager"].includes(currentRole ?? "") &&
    (pr.stage === "LogisticsOfficer" || pr.stage === "LogisticsManager");
  const isExecutive = currentRole === "DeputyCEO" || currentRole === "CEO";
  const allowEstimatedInputs =
    isExecutive ||
    isLogisticsStageOwner ||
    ((currentRole === "OfficeManager" || isExecutive) && pr.stage === "OfficeProcurement") ||
    (isExecutive && (pr.stage === "LogisticsOfficer" || pr.stage === "LogisticsManager"));
  const allowActualInputs =
    isExecutive ||
    ((currentRole === "FieldProcurement" || isExecutive) && pr.stage === "FieldProcurement") ||
    ((currentRole === "FinancePayment" || isExecutive) && pr.stage === "FinanceAdminReview") ||
    ((currentRole === "FinanceBudget" || isExecutive) && pr.stage === "FinancePayment") ||
    ((currentRole === "OfficeManager" || isExecutive) && pr.stage === "OfficeProcurement");
  const allowActualQtyInputs =
    isExecutive ||
    ((currentRole === "FieldProcurement" || isExecutive) && pr.stage === "FieldProcurement") ||
    ((currentRole === "OfficeManager" || isExecutive) && pr.stage === "OfficeProcurement");
  const isFinanceUser = ["FinancePayment", "FinanceBudget"].includes(currentRole ?? "");
  const allowFinanceReview =
    ["FinancePayment", "FinanceBudget"].includes(currentRole ?? "") &&
    ["FinanceAdminReview", "FinancePayment"].includes(pr.stage);
  const allowPricingEdit = allowEstimatedInputs || allowActualInputs || allowFinanceReview;
  const allowStructureEdit = isExecutive || isLogisticsStageOwner;
  const restrictedView = currentRole === "FieldProcurement" && !allowActualInputs;
  const canApprove = canRoleApproveStage(pr.stage, currentRole);
  const showApproval = canApprove && !approvalsReadOnly;
  const canUploadPaymentSlip = ["FinancePayment", "FinanceBudget"].includes(currentRole ?? "");
  const canViewPaymentSlip = true;
  const canEditCondition = allowEstimatedInputs;
  const canSeeFinanceNotes = allowFinanceReview || isFinanceUser;
  const showVendorReceipt = true;

  const readonlyLines = useMemo(() => {
    if (allowPricingEdit) return null;
    if (!Array.isArray(pr.lines)) return [];
    return pr.lines.map((line) => {
      const meta = parseLineNote(line.note);
      return {
        id: line.id,
        itemType: line.itemType,
        unit: line.unit,
        quantity: toNumberValue(line.quantity) ?? 0,
        estimatedUnitPrice: toNumberValue(line.estimatedUnitPrice),
        estimatedTotalPrice: toNumberValue(line.estimatedTotalPrice),
        actualUnitPrice: toNumberValue(line.actualUnitPrice),
        actualTotalPrice: toNumberValue(line.actualTotalPrice),
        note: line.note ?? null,
        condition: meta.condition ?? "Pending",
        actualQty: meta.actualQty ?? null,
        receiptStatus: meta.receiptStatus ?? (meta.receiptUrl ? "uploaded" : "pending"),
        receiptDueAt: meta.receiptDueAt ?? "",
        financeReceiptNote: meta.financeReceiptNote ?? "",
        inventoryItem: line.inventoryItem ?? null,
      };
    });
  }, [allowPricingEdit, pr.lines]);
  const [lines, setLines] = useState<LineForm[]>(() => buildLineForm(pr));
  const [baselineLines, setBaselineLines] = useState<LineForm[]>(() => buildLineForm(pr));
  const [pricingBusy, setPricingBusy] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const inventoryDetailCache = useRef<Record<string, InventoryItem>>({});
  const [activeSuggestion, setActiveSuggestion] = useState<string | null>(null);
  const [paymentSlips, setPaymentSlips] = useState<PR["paymentSlips"]>(() => pr.paymentSlips ?? []);
  const [rejectedQtyMap, setRejectedQtyMap] = useState<Record<string, string>>({});
  const [lineQaDecision, setLineQaDecision] = useState<Record<string, "accept" | "reject" | "partial">>(() => ({}));
  const [vendorSlipFiles, setVendorSlipFiles] = useState<Record<string, File | null>>({});
  const [vendorSlipCaptions, setVendorSlipCaptions] = useState<Record<string, string>>({});
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorFile, setNewVendorFile] = useState<File | null>(null);
  const [newVendorCaption, setNewVendorCaption] = useState("");
  const [deleteSlipTarget, setDeleteSlipTarget] = useState<{ id: string; label: string } | null>(null);
  const vendorEntries = useMemo(() => {
    const map = new Map<string, { name: string; vendorId?: string }>();
    const makeKey = (vendorId?: string | null, name?: string | null) =>
      vendorId ? `id:${vendorId}` : name ? `name:${name.trim().toLowerCase()}` : null;

    (paymentSlips ?? []).forEach((slip) => {
      const key = makeKey(slip.vendorId, slip.vendor?.name) ?? slip.id;
      if (!map.has(key)) {
        map.set(key, { name: slip.vendor?.name || "Vendor", vendorId: slip.vendorId });
      }
    });

    lines.forEach((line) => {
      const meta = parseLineNote(line.note);
      const key = makeKey(meta.vendorId, meta.vendor);
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, { name: meta.vendor?.trim() || "Vendor", vendorId: meta.vendorId || undefined });
      }
    });

    return Array.from(map.entries()).map(([key, val]) => ({
      key,
      name: val.name,
      vendorId: val.vendorId,
    }));
  }, [lines, paymentSlips]);

  const inventoryOptions = useMemo(() => {
    const isOfficeManager = currentRole === "OfficeManager";
    const filtered = isOfficeManager
      ? inventoryItems.filter((item) => {
          const locEnum = item.locationEnum ?? null;
          const locText = item.location?.toLowerCase();
          return locEnum === "OFFICE" || locText === "office";
        })
      : inventoryItems;
    return filtered.map((item) => {
      const readableName = item.nameEn?.trim() || item.nameAm?.trim() || item.code || "Unnamed item";
      const labelParts = [item.code?.trim(), readableName].filter(Boolean);
      const label = labelParts.join(" — ") || readableName;
      return { id: item.id, label };
    });
  }, [inventoryItems, currentRole]);

  const fetchInventoryItems = useCallback(async () => {
    try {
      setInventoryLoading(true);
      const list = await listInventory();
      setInventoryItems(list);
    } catch (err) {
      console.error(err);
    } finally {
      setInventoryLoading(false);
    }
  }, []);

  const fetchInventoryDetail = useCallback(async (inventoryId: string) => {
    if (inventoryDetailCache.current[inventoryId]) {
      return inventoryDetailCache.current[inventoryId];
    }
    const detail = await getInventoryItem(inventoryId);
    inventoryDetailCache.current[inventoryId] = detail;
    return detail;
  }, []);

  useEffect(() => {
    if (!allowStructureEdit) return;
    if (inventoryItems.length > 0 || inventoryLoading) return;
    fetchInventoryItems().catch(() => {});
  }, [allowStructureEdit, inventoryItems.length, inventoryLoading, fetchInventoryItems]);

  useEffect(() => {
    const next = buildLineForm(pr);
    setLines(next);
    setBaselineLines(next);
    setRemovedLineIds([]);
    setPaymentSlips(pr.paymentSlips ?? []);
    setVendorSlipFiles({});
    setVendorSlipCaptions({});
  }, [pr]);

  const sendBackTarget: Roles | undefined = pr.stage === "LogisticsManager" ? "InventoryManager" : undefined;

  async function act(action: "approve" | "reject") {
    if (action === "approve" && allowPricingEdit && pricingDirty) {
      const saved = await savePricing();
      if (!saved) return;
    }
    let rejectedPayload: Array<{ lineId: string; rejectedQty: number }> | undefined;
    if (action === "reject" && currentRole === "LogisticsManager") {
      const byId = new Map(lines.map((l) => [l.id, l]));
      rejectedPayload = Object.entries(lineQaDecision)
        .map(([lineId, decision]) => {
          const line = byId.get(lineId);
          if (!line) return null;
          const qty = Number(line.quantity);
          if (decision === "reject") {
            return { lineId, rejectedQty: Number.isFinite(qty) ? qty : 0 };
          }
          if (decision === "partial") {
            const val = Number(rejectedQtyMap[lineId]);
            return Number.isFinite(val) && val > 0 ? { lineId, rejectedQty: val } : null;
          }
          return null;
        })
        .filter((v): v is { lineId: string; rejectedQty: number } => !!v);
      if (rejectedPayload.length) {
        // validate against current quantities
        const byId = new Map(lines.map((l) => [l.id, l]));
        for (const entry of rejectedPayload) {
          const line = byId.get(entry.lineId);
          if (!line) {
            alert("One of the rejected lines is invalid. Please refresh and try again.");
            return;
          }
          const qty = Number(line.quantity);
          if (!Number.isFinite(qty) || entry.rejectedQty > qty) {
            alert("Rejected quantity cannot exceed the line quantity.");
            return;
          }
        }
      } else {
        rejectedPayload = undefined;
      }
    }
    setBusy(true);
    try {
      const body =
        action === "approve"
          ? { comment: comment || undefined }
          : {
              comment: comment || undefined,
              ...(sendBackTarget ? { sendBackTo: sendBackTarget } : {}),
              ...(rejectedPayload ? { rejectedQuantities: rejectedPayload } : {}),
            };
      const r = await authFetch(`${API}/prs/${pr.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      onChanged();
      onClose();
    } catch (e) {
      alert(typeof e === "string" ? e : (e as any).message || "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadPaymentSlips() {
    const r = await authFetch(`${API}/prs/${pr.id}/payment-slips`);
    if (r.ok) setPaymentSlips(await r.json());
  }
  useEffect(() => {
    loadPaymentSlips();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr.id]);

  const getSlipForVendor = useCallback(
    (vendorId?: string, name?: string) => {
      if (!paymentSlips) return null;
      return (
        paymentSlips.find((s) => (vendorId ? s.vendorId === vendorId : false)) ??
        paymentSlips.find(
          (s) =>
            !vendorId &&
            name &&
            s.vendor?.name &&
            s.vendor.name.toLowerCase() === name.toLowerCase(),
        ) ??
        null
      );
    },
    [paymentSlips],
  );

  async function uploadVendorSlip(entryKey: string, vendorId?: string, vendorName?: string) {
    const file = vendorId ? vendorSlipFiles[entryKey] : vendorSlipFiles[entryKey] || newVendorFile;
    if (!file) {
      alert("Please choose a file first.");
      return;
    }
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (vendorId) fd.append("vendorId", vendorId);
      if (!vendorId && vendorName) fd.append("vendorName", vendorName);
      const caption =
        vendorSlipCaptions[entryKey] ||
        (!vendorId ? newVendorCaption : "");
      if (caption) fd.append("caption", caption);
      const r = await authFetch(`${API}/prs/${pr.id}/payment-slips`, {
        method: "POST",
        body: fd,
      });
      if (!r.ok) throw new Error(await r.text());
      setVendorSlipFiles((prev) => ({ ...prev, [entryKey]: null }));
      setVendorSlipCaptions((prev) => ({ ...prev, [entryKey]: "" }));
      if (!vendorId) {
        setNewVendorFile(null);
        setNewVendorName("");
        setNewVendorCaption("");
      }
      await loadPaymentSlips();
    } catch (err: any) {
      alert(err?.message || "Failed to upload payment slip");
    }
  }

  async function deleteVendorSlip(slipId: string) {
    try {
      const r = await authFetch(`${API}/prs/payment-slips/${slipId}`, { method: "DELETE" });
      if (!r.ok) throw new Error(await r.text());
      await loadPaymentSlips();
    } catch (err: any) {
      alert(err?.message || "Failed to delete payment slip");
    }
  }

  const baselineMap = useMemo(
    () => new Map(baselineLines.map((line) => [line.id, line])),
    [baselineLines],
  );

  const pricingDirty = useMemo(() => {
    const structuralChange = removedLineIds.length > 0 || lines.some((line) => line.isNew);
    const fieldChange = lines.some((line) => {
      const base = baselineMap.get(line.id);
      if (!base) return false;
      const qtyChanged = !moneyEquals(toNumberValue(line.quantity), toNumberValue(base.quantity));
      return (
        qtyChanged ||
        line.itemType.trim() !== base.itemType.trim() ||
        line.unit.trim() !== base.unit.trim() ||
        line.estimatedUnitPrice !== base.estimatedUnitPrice ||
        line.estimatedTotalPrice !== base.estimatedTotalPrice ||
        line.actualUnitPrice !== base.actualUnitPrice ||
        line.actualTotalPrice !== base.actualTotalPrice ||
        line.actualQty !== base.actualQty ||
        line.condition !== base.condition ||
        line.financeReceiptNote !== base.financeReceiptNote
      );
    });
    return structuralChange || fieldChange;
  }, [lines, baselineMap, removedLineIds]);

  const handleInlineInventorySearch = (lineId: string, value: string) => {
    if (!allowStructureEdit) return;
    setPricingError(null);
    if (!inventoryItems.length && !inventoryLoading) {
      fetchInventoryItems().catch(() => {});
    }
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId || !line.isNew) return line;
        return {
          ...line,
          inventorySearch: value,
          inventoryItemId: null,
          itemType: value,
          unit: line.unit || "pcs",
        };
      }),
    );
  };

  const handleInlineInventorySelect = useCallback(
    (lineId: string, inventoryId: string) => {
      if (!allowStructureEdit) return;
      if (!inventoryId) {
        setLines((prev) =>
          prev.map((line) =>
            line.id === lineId ? { ...line, inventoryItemId: null, itemType: "", unit: "", inventorySearch: "" } : line,
          ),
        );
        setActiveSuggestion(null);
        return;
      }
      fetchInventoryDetail(inventoryId)
        .then((detail) => {
          const resolvedName = detail.nameEn?.trim() || detail.nameAm || detail.code || "";
          const resolvedUnit = detail.unitEn || detail.unitAm || "";
          const labelParts = [detail.code?.trim(), resolvedName].filter(Boolean);
          const estimatedSource = detail.latestPricing?.estimatedUnitPrice ?? detail.lastPurchasePrice ?? null;
          const estimatedNumeric =
            typeof estimatedSource === "string" ? Number(estimatedSource) : Number(estimatedSource ?? NaN);
          setLines((prev) =>
            prev.map((line) => {
              if (line.id !== lineId) return line;
              const qtyNum = toNumberValue(line.quantity);
              const quantityValue = qtyNum != null && qtyNum > 0 ? qtyNum : 1;
              const estimatedUnitPrice =
                Number.isFinite(estimatedNumeric) ? roundToTwo(estimatedNumeric).toFixed(2) : "";
              const estimatedTotalPrice =
                estimatedUnitPrice && quantityValue != null
                  ? roundToTwo(Number(estimatedUnitPrice) * quantityValue).toFixed(2)
                  : "";
              return {
                ...line,
                inventoryItemId: inventoryId,
                itemType: resolvedName,
                unit: resolvedUnit,
                inventorySearch: labelParts.join(" — ") || resolvedName,
                quantity: quantityValue.toString(),
                estimatedUnitPrice,
                estimatedTotalPrice,
              };
            }),
          );
          setActiveSuggestion(null);
        })
        .catch(() => {});
    },
    [allowStructureEdit, fetchInventoryDetail],
  );

const addInlineLine = () => {
  setPricingError(null);
  if (!inventoryItems.length && !inventoryLoading) {
    fetchInventoryItems().catch(() => {});
  }
  setLines((prev) => [...prev, makeEditableLine()]);
};

const removeInlineLine = (lineId: string) => {
    setPricingError(null);
    setLines((prev) => prev.filter((line) => line.id !== lineId));
    if (baselineMap.has(lineId)) {
      setRemovedLineIds((prev) => (prev.includes(lineId) ? prev : [...prev, lineId]));
    }
  };

const handleQuantityInputChange = (id: string, value: string) => {
    setPricingError(null);
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, quantity: value };
        const qty = toNumberValue(value);
        const estUnit = parseMoneyInput(next.estimatedUnitPrice);
        if (qty != null && estUnit != null) {
          next.estimatedTotalPrice = roundToTwo(qty * estUnit).toFixed(2);
        }
        const actUnit = parseMoneyInput(next.actualUnitPrice);
        if (qty != null && actUnit != null) {
          next.actualTotalPrice = roundToTwo(qty * actUnit).toFixed(2);
        }
        return next;
      }),
    );
  };

  const handleLineChange = (
    id: string,
    field: "estimatedUnitPrice" | "estimatedTotalPrice" | "actualUnitPrice" | "actualTotalPrice",
    value: string,
  ) => {
    setPricingError(null);
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, [field]: value };
        if (field === "estimatedUnitPrice") {
          const qty = toNumberValue(line.quantity);
          const unit = parseMoneyInput(value);
          if (qty != null && unit != null) {
            next.estimatedTotalPrice = roundToTwo(qty * unit).toFixed(2);
          }
        }
        if (field === "actualUnitPrice") {
          const qtyCandidate = toNullableNumber(line.actualQty);
          const qty = qtyCandidate ?? toNumberValue(line.quantity);
          const unit = parseMoneyInput(value);
          if (qty != null && unit != null) {
            next.actualTotalPrice = roundToTwo(qty * unit).toFixed(2);
          }
        }
        return next;
      }),
    );
  };

  const handleActualQtyChange = (id: string, value: string) => {
    setPricingError(null);
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, actualQty: value };
        const qty = toNullableNumber(value);
        const unit = toNullableNumber(line.actualUnitPrice);
        if (qty != null && unit != null) {
          next.actualTotalPrice = roundToTwo(qty * unit).toFixed(2);
        }
        return next;
      }),
    );
  };

  const handleConditionChange = (id: string, value: string) => {
    if (!canEditCondition) return;
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, condition: value } : line)));
  };

  const handleFinanceReceiptNoteChange = (id: string, value: string) => {
    setPricingError(null);
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, financeReceiptNote: value } : line)));
  };

  const resetPricing = () => {
    setLines(baselineLines.map((line) => ({ ...line })));
    setPricingError(null);
    setRemovedLineIds([]);
  };

  const metaFromLine = (line: LineForm) => {
    const meta: LineMeta = {};
    if (line.condition && line.condition !== "Pending") {
      meta.condition = line.condition;
    }
    const actualQtyValue = toNullableNumber(line.actualQty);
    if (actualQtyValue != null) {
      meta.actualQty = actualQtyValue;
    }
    if (line.receiptStatus && line.receiptStatus !== "pending") {
      meta.receiptStatus = line.receiptStatus;
    }
    if (line.receiptDueAt?.trim()) {
      meta.receiptDueAt = line.receiptDueAt;
    }
    if (line.financeReceiptNote?.trim()) {
      meta.financeReceiptNote = line.financeReceiptNote.trim();
    }
    return serializeLineMeta(meta);
  };

  const savePricing = async (): Promise<boolean> => {
    if (allowStructureEdit && lines.length === 0) {
      setPricingError("At least one item must remain in the purchase request.");
      return false;
    }

    const canTouchActuals = allowActualInputs || allowActualQtyInputs;
    const newLines = lines.filter((line) => line.isNew);
    const quantityMap = new Map<string, number>();
    for (const line of lines) {
      const qty = toNumberValue(line.quantity);
      const coercedQty = qty != null && qty > 0 ? qty : 1;
      quantityMap.set(line.id, coercedQty);
    }

    const patches = lines
      .map((line) => {
        if (line.isNew) return null;
        const base = baselineMap.get(line.id);
        if (!base) return null;
        const patch: Record<string, any> = { id: line.id };
        const requestedQty = quantityMap.get(line.id);
        if (requestedQty == null) return null;
        const actualQtyInput = toNullableNumber(line.actualQty);
        const actualQtyForCalc = actualQtyInput ?? requestedQty;

        if (allowStructureEdit) {
          // Always send a positive quantity; clamp to 1 if somehow zero/invalid.
          patch.quantity = requestedQty > 0 ? requestedQty : 1;
          const nextItem =
            (line.itemType || line.inventorySearch || base.itemType || "Item").trim() || "Item";
          patch.itemType = nextItem;
          const nextUnit = (line.unit || base.unit || "pcs").trim() || "pcs";
          patch.unit = nextUnit;
        }

        const baseEstUnit = toNullableNumber(base.estimatedUnitPrice);
        const estUnitProvided = hasMoneyInput(line.estimatedUnitPrice);
        const resolvedEstUnit = estUnitProvided
          ? parseMoneyInput(line.estimatedUnitPrice) ?? baseEstUnit
          : baseEstUnit;
        const baseEstTotal = toNullableNumber(base.estimatedTotalPrice);
        const estTotalProvided = hasMoneyInput(line.estimatedTotalPrice);
        const providedTotal = estTotalProvided ? parseMoneyInput(line.estimatedTotalPrice) : null;
        const computedTotal =
          resolvedEstUnit != null && Number.isFinite(requestedQty)
            ? roundToTwo(resolvedEstUnit * requestedQty)
            : null;
        const resolvedEstTotal =
          providedTotal != null
            ? providedTotal
            : computedTotal != null
              ? computedTotal
              : baseEstTotal;

        if (allowEstimatedInputs) {
          patch.estimatedUnitPrice = resolvedEstUnit ?? null;
          patch.estimatedTotalPrice = resolvedEstTotal ?? null;
        }

        if (canTouchActuals) {
          const baseActUnit = toNullableNumber(base.actualUnitPrice);
          const actUnitProvided = hasMoneyInput(line.actualUnitPrice);
          const nextActUnit = actUnitProvided
            ? parseMoneyInput(line.actualUnitPrice) ?? baseActUnit
            : baseActUnit;
          if (!moneyEquals(nextActUnit, baseActUnit)) {
            patch.actualUnitPrice = nextActUnit;
          }

          const baseActTotal = toNullableNumber(base.actualTotalPrice);
          const actTotalProvided = hasMoneyInput(line.actualTotalPrice);
          let nextActTotal = actTotalProvided ? parseMoneyInput(line.actualTotalPrice) : null;
          if (!actTotalProvided) {
            nextActTotal =
              nextActUnit != null && Number.isFinite(actualQtyForCalc)
                ? roundToTwo(nextActUnit * actualQtyForCalc)
                : baseActTotal;
          } else if (nextActTotal == null) {
            nextActTotal = baseActTotal;
          }
          if (!moneyEquals(nextActTotal, baseActTotal)) {
            patch.actualTotalPrice = nextActTotal;
          }
        }

        const baseMeta = parseLineNote(base.note);
        const nextMeta: LineMeta = { ...baseMeta };
        if (line.condition && line.condition !== baseMeta.condition) {
          nextMeta.condition = line.condition;
        }
        if (allowActualQtyInputs) {
          const baseActualQty = typeof baseMeta.actualQty === "number" ? baseMeta.actualQty : null;
          const actualQtyChanged = !moneyEquals(actualQtyInput ?? null, baseActualQty ?? null);
          if (actualQtyChanged) {
            if (actualQtyInput == null) {
              delete nextMeta.actualQty;
            } else {
              nextMeta.actualQty = actualQtyInput;
            }
          }
        }
        const financeNoteChanged =
          (line.financeReceiptNote?.trim() ?? "") !== (baseMeta.financeReceiptNote?.trim() ?? "");
        if (financeNoteChanged) {
          if (line.financeReceiptNote.trim()) {
            nextMeta.financeReceiptNote = line.financeReceiptNote.trim();
          } else {
            delete nextMeta.financeReceiptNote;
          }
        }
        const baseMetaString = serializeLineMeta(baseMeta);
        const nextMetaString = serializeLineMeta(nextMeta);
        if (nextMetaString !== baseMetaString) {
          patch.note = nextMetaString;
        }

        return Object.keys(patch).length > 1 ? patch : null;
      })
      .filter(Boolean) as Array<Record<string, any>>;

    const additionsPayload = allowStructureEdit
      ? newLines
          .map((line) => {
            const qty = quantityMap.get(line.id);
            if (qty == null) return null;
            const estUnit = parseMoneyInput(line.estimatedUnitPrice);
            const estTotalRaw = parseMoneyInput(line.estimatedTotalPrice);
            const itemDesc =
              (line.itemType || line.inventorySearch || "Item").trim() || "Item";
            const estimatedTotal =
              estTotalRaw != null
                ? estTotalRaw
                : estUnit != null
                  ? roundToTwo(estUnit * qty)
                  : null;
            const payload: Record<string, any> = {
              itemType: itemDesc,
              unit: (line.unit || "pcs").trim(),
              quantity: qty > 0 ? qty : 1,
              estimatedUnitPrice: estUnit,
              estimatedTotalPrice: estimatedTotal,
              inventoryItemId: line.inventoryItemId ?? undefined,
            };
            const metaString = metaFromLine(line);
            if (metaString) payload.note = metaString;
            return payload;
          })
          .filter(Boolean)
      : [];

    const removalsPayload = allowStructureEdit ? removedLineIds : [];

    if (!patches.length && !additionsPayload.length && removalsPayload.length === 0) {
      setPricingError("No changes to save");
      return false;
    }

    setPricingBusy(true);
    setPricingError(null);
    try {
      const payload: Record<string, unknown> = {};
      if (patches.length) payload.lines = patches;
      if (additionsPayload.length) payload.addLines = additionsPayload;
      if (removalsPayload.length) payload.removeLineIds = removalsPayload;
      const res = await authFetch(`${API}/prs/${pr.id}/lines`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const updated: PR = await res.json();
      const next = buildLineForm(updated);
      setLines(next);
      setBaselineLines(next.map((line) => ({ ...line })));
      setRemovedLineIds([]);
      onChanged();
      return true;
    } catch (e: any) {
      setPricingError(e?.message || "Failed to save pricing");
      return false;
    } finally {
      setPricingBusy(false);
    }
  };

  const rawLines = (allowPricingEdit ? lines : readonlyLines ?? pr.lines) as Array<Record<string, any>>;
  const subtotalSource: Array<Record<string, any>> = Array.isArray(rawLines) ? rawLines : [];
  const estimatedSubtotal = calcSubtotal(subtotalSource, "estimatedTotalPrice");
  const actualValues = subtotalSource.map((line) => deriveActualTotal(line));
  const actualSubtotalRaw = actualValues.reduce<number>((sum, val) => sum + (val ?? 0), 0);
  const actualSubtotal = pr.actSubtotal ?? (actualValues.every((v) => v == null) ? null : actualSubtotalRaw);
  const hasEstimatedSubtotal = subtotalSource.some((line) => {
    const val = line.estimatedTotalPrice;
    return typeof val === "number" ? Number.isFinite(val) : String(val ?? "").trim() !== "";
  });
  const hasActualSubtotal = actualSubtotal != null || actualValues.some((val) => val != null);
  const partialSummary = useMemo(() => {
    return pr.lines
      .map((line) => {
        const requested = toNumberValue(line.quantity) ?? 0;
        if (!requested) return null;
        const actualQty = derivePersistedActualQty(line);
        if (actualQty == null) return null;
        if (actualQty >= requested - 0.001) return null;
        return { id: line.id, item: line.itemType, requested, actual: actualQty };
      })
      .filter((item): item is { id: string; item: string; requested: number; actual: number } => Boolean(item));
  }, [pr.lines]);
  const showRejectedBadge = pr.stage === "Rejected";

  return (
    <div className="border-t border-gray-200 pb-6">
      <div className="space-y-6 px-2 py-4">
        <div className="rounded-xl border border-gray-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold text-slate-900">{pr.refNo}</div>
              <div className="text-sm text-slate-500">{new Date(pr.prDate).toLocaleString()}</div>
            </div>
            <div className="flex items-center gap-2">
              <StagePill stage={pr.stage} />
              {showRejectedBadge && (
                <span className="inline-flex items-center rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-700">
                  Rejected
                </span>
              )}
            </div>
          </div>
        </div>
        {/* Items */}
        <div className="rounded-xl border border-gray-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Items</h3>
            {!restrictedView && (
              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
                <span>Site: {pr.site || "-"}</span>
                {allowPricingEdit && !completed && (
                  <div className="flex items-center gap-2">
                    {allowStructureEdit && (
                      <button
                        onClick={addInlineLine}
                        className="rounded-lg border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50"
                        type="button"
                      >
                        Add item
                      </button>
                    )}
                    <button
                      onClick={resetPricing}
                      disabled={!pricingDirty || pricingBusy}
                      className="rounded-lg border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Reset
                    </button>
                    <button
                      onClick={savePricing}
                      disabled={!pricingDirty || pricingBusy}
                      className="rounded-lg bg-gray-900 px-3 py-1 text-xs font-medium text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {pricingBusy ? "Saving…" : "Save"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          {restrictedView ? (
            <div className="overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="text-left py-2 px-2 min-w-[220px]">Item</th>
                    <th className="text-right py-2 px-2">Actual U.Price</th>
                    <th className="text-right py-2 px-2">Actual Qty</th>
                    <th className="text-right py-2 px-2">Actual T.Price</th>
                    <th className="text-left py-2 px-2">Condition</th>
                  </tr>
                </thead>
                <tbody>
                  {pr.lines.map((line) => {
                    const actualValue = deriveActualTotal(line);
                    const actualQtyValue = computeActualQuantity(
                      parseLineNote(line.note).actualQty ?? null,
                      line.actualUnitPrice,
                      line.actualTotalPrice,
                    );
                    const actualClass =
                      actualValue != null ? "text-red-600 font-semibold" : "text-gray-500 italic";
                    return (
                      <tr key={line.id} className="border-t">
                        <td className="py-2 px-2 align-top min-w-[220px]">
                          <div>{line.itemType}</div>
                          {line.inventoryItem?.code && (
                            <div className="text-xs text-gray-500">{line.inventoryItem.code}</div>
                          )}
                        </td>
                        <td className={`py-2 px-2 text-right ${actualClass}`}>
                          {formatCurrencyDisplay(line.actualUnitPrice)}
                        </td>
                        <td className={`py-2 px-2 text-right ${actualClass}`}>
                          {formatCurrencyDisplay(actualValue)}
                        </td>
                        <td className={`py-2 px-2 text-right ${actualQtyValue != null ? "text-red-600 font-semibold" : "text-gray-500"}`}>
                          {actualQtyValue != null ? actualQtyValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}
                        </td>
                        <td className="py-2 px-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              CONDITION_CLASSES[parseLineNote(line.note).condition ?? "Pending"] ??
                              CONDITION_CLASSES.Pending
                            }`}
                          >
                            {getConditionLabel(parseLineNote(line.note).condition ?? "Pending")}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-gray-600">
                    <th className="text-left py-2 px-2">Item</th>
                    <th className="text-left py-2 px-2">Unit</th>
                    <th className="text-right py-2 px-2">Qty</th>
                    <th className="text-right py-2 px-2">Est. U.Price</th>
                    <th className="text-right py-2 px-2">Est T.Price</th>
                    <th className="text-right py-2 px-2">Actual U.Price</th>
                    <th className="text-right py-2 px-2">Act. Qty</th>
                    <th className="text-right py-2 px-2">Actual T.Price</th>
                    <th className="text-left py-2 px-2">Condition</th>
                    {showVendorReceipt && <th className="text-left py-2 px-2">Vendor & Receipt</th>}
                    {showVendorReceipt && <th className="text-left py-2 px-2">Notes</th>}
                    {currentRole === "LogisticsManager" && <th className="text-left py-2 px-2">QA Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    let lastVendorKey: string | null = null;
                    const totalColumns = showVendorReceipt ? (currentRole === "LogisticsManager" ? 12 : 11) : (currentRole === "LogisticsManager" ? 10 : 9);
                    return (Array.isArray(rawLines) ? rawLines : []).map((line) => {
                      const original = Array.isArray(pr.lines) ? pr.lines.find((l) => l.id === line.id) : undefined;
                      const displaySource = allowPricingEdit ? line : (original ?? line);
                      const metaSource = allowPricingEdit ? parseLineNote(line.note) : parseLineNote(displaySource.note);
                      const receiptHref = metaSource.receiptUrl
                        ? metaSource.receiptUrl.startsWith("http")
                          ? metaSource.receiptUrl
                          : `${API.replace(/\/api\/?$/, "")}${metaSource.receiptUrl.startsWith("/") ? metaSource.receiptUrl : `/${metaSource.receiptUrl}`}`
                        : null;
                      const quantityValue = toNumberValue(displaySource.quantity);
                      const quantityDisplay =
                        quantityValue != null
                          ? quantityValue.toLocaleString()
                          : String(displaySource.quantity ?? "-");
                      const derivedActual = deriveActualTotal(displaySource);
                      const hasActual = derivedActual != null || toNullableNumber(displaySource.actualUnitPrice) != null;
                      const actualTextClass = hasActual ? "text-red-600 font-semibold" : "text-gray-500";
                      const actualQtyField = allowPricingEdit ? line.actualQty : metaSource.actualQty ?? null;
                      const actualQtyValue = computeActualQuantity(
                        actualQtyField,
                        displaySource.actualUnitPrice,
                        displaySource.actualTotalPrice,
                      );
                      const partialFlag =
                        actualQtyValue != null &&
                        quantityValue != null &&
                        actualQtyValue < (quantityValue || 0) - 0.001;
                      const conditionValue = allowPricingEdit ? line.condition : metaSource.condition ?? "Pending";
                      const rawReceiptStatus = allowPricingEdit ? line.receiptStatus : metaSource.receiptStatus;
                      const receiptStatusValue: ReceiptStatus = (rawReceiptStatus ?? "pending") as ReceiptStatus;
                      const receiptDueAtValue =
                        (allowPricingEdit ? line.receiptDueAt : metaSource.receiptDueAt) ?? "";
                      const followUp = describeFollowUp(receiptStatusValue, receiptDueAtValue);
                      const financeNoteValue = allowPricingEdit
                        ? line.financeReceiptNote
                        : metaSource.financeReceiptNote ?? "";
                      const showFinanceNoteInput = isFinanceUser && ["FinanceAdminReview", "FinancePayment"].includes(pr.stage);
                      const vendorName = metaSource.vendor?.trim() || "Vendor not set";
                      const vendorKey = `${metaSource.vendorId ?? vendorName}::${vendorName}`;
                      const showVendorHeader = isFinanceUser && vendorKey !== lastVendorKey;
                      if (showVendorHeader) {
                        lastVendorKey = vendorKey;
                      }
                      return (
                        <Fragment key={line.id}>
                          {showVendorHeader && (
                            <tr className="bg-slate-100 text-xs text-slate-600">
                              <td colSpan={totalColumns} className="px-2 py-1 font-semibold text-left">
                                Vendor: <span className="text-slate-900">{vendorName}</span>
                                {metaSource.vendorBank && (
                                  <span className="ml-3 text-slate-500">Bank: {metaSource.vendorBank}</span>
                                )}
                                {metaSource.vendorAccount && (
                                  <span className="ml-3 text-slate-500">Account: {metaSource.vendorAccount}</span>
                                )}
                                {(metaSource as any).rejectedQty ? (
                                  <span className="ml-3 inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                                    Partial rejected: {(metaSource as any).rejectedQty}
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          )}
                        <tr className="border-t align-top">
                        <td className="py-2 px-2 align-top">
                          {line.isNew && allowStructureEdit ? (
                            <div className="space-y-1">
                              <div className="relative">
                                <input
                                  value={line.inventorySearch}
                                  onChange={(e) => handleInlineInventorySearch(line.id, e.target.value)}
                                  onFocus={() => setActiveSuggestion(line.id)}
                                  onBlur={() => setTimeout(() => setActiveSuggestion(null), 150)}
                                  placeholder="Search inventory item…"
                                  className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
                                />
                                {activeSuggestion === line.id && (
                                  <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                                    {(() => {
                                      const term = line.inventorySearch.trim().toLowerCase();
                                      const opts = term
                                        ? inventoryOptions.filter((opt) => opt.label.toLowerCase().includes(term))
                                        : inventoryOptions.slice(0, 25);
                                      if (!opts.length) {
                                        return (
                                          <div className="px-3 py-2 text-xs text-gray-500">
                                            {inventoryLoading ? "Loading inventory…" : "No matches"}
                                          </div>
                                        );
                                      }
                                      return opts.map((opt) => (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            handleInlineInventorySelect(line.id, opt.id);
                                          }}
                                          className="w-full px-3 py-1 text-left text-sm hover:bg-gray-100"
                                        >
                                          <span className="truncate">{opt.label}</span>
                                        </button>
                                      ));
                                    })()}
                                  </div>
                                )}
                              </div>
                              {line.itemType && (
                                <div className="text-xs text-gray-500">Selected: {line.itemType}</div>
                              )}
                              <button
                                type="button"
                                onClick={() => removeInlineLine(line.id)}
                                className="text-xs text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div>{displaySource.itemType ?? line.itemType}</div>
                              {(displaySource.inventoryItem?.code || displaySource.inventoryItem?.nameEn) && (
                                <div className="text-xs text-gray-500">
                                  {displaySource.inventoryItem?.code ?? displaySource.inventoryItem?.nameEn}
                                </div>
                              )}
                              {(metaSource as any).rejectedQty ? (
                                <div className="text-xs text-rose-600">
                                  Rejected qty: {(metaSource as any).rejectedQty}
                                </div>
                              ) : null}
                              {allowStructureEdit && (
                                <button
                                  type="button"
                                  onClick={() => removeInlineLine(line.id)}
                                  className="text-xs text-rose-600 hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          {displaySource.unit ?? (line.unit || (line.isNew ? "—" : ""))}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {allowStructureEdit ? (
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.quantity}
                              onChange={(e) => handleQuantityInputChange(line.id, e.target.value)}
                              className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-right text-sm"
                              placeholder="0"
                            />
                          ) : (
                            quantityDisplay
                          )}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {allowPricingEdit ? (
                            <input
                              type="number"
                              step="0.01"
                              value={line.estimatedUnitPrice}
                              onChange={(e) => handleLineChange(line.id, "estimatedUnitPrice", e.target.value)}
                              className="w-24 rounded-lg border px-2 py-1 text-right"
                            />
                          ) : (
                            formatCurrencyDisplay(line.estimatedUnitPrice)
                          )}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {allowPricingEdit ? (
                            <input
                              type="number"
                              step="0.01"
                              value={line.estimatedTotalPrice}
                              onChange={(e) => handleLineChange(line.id, "estimatedTotalPrice", e.target.value)}
                              className="w-28 rounded-lg border px-2 py-1 text-right"
                            />
                          ) : (
                            formatCurrencyDisplay(displaySource.estimatedTotalPrice as any)
                          )}
                        </td>
                        <td className={`py-2 px-2 text-right ${actualTextClass}`}>
                          {allowActualQtyInputs ? (
                            <input
                              type="number"
                              step="0.01"
                              value={line.actualUnitPrice}
                              onChange={(e) => handleLineChange(line.id, "actualUnitPrice", e.target.value)}
                              className="w-24 rounded-lg border px-2 py-1 text-right"
                            />
                          ) : (
                            formatCurrencyDisplay(displaySource.actualUnitPrice as any)
                          )}
                        </td>
                        <td className={`py-2 px-2 text-right ${partialFlag ? "text-red-600 font-semibold" : ""}`}>
                          {allowActualQtyInputs ? (
                            <div className="flex flex-col items-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                value={line.actualQty}
                                onChange={(e) => handleActualQtyChange(line.id, e.target.value)}
                                className="w-24 rounded-lg border px-2 py-1 text-right"
                                placeholder="Qty"
                              />
                              <div className="text-xs text-gray-500">
                                Requested {quantityDisplay || "-"}
                              </div>
                              {partialFlag && (
                                <div className="text-xs text-red-600">
                                  Fulfilled {actualQtyValue?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "-"}
                                </div>
                              )}
                            </div>
                          ) : (
                            <>
                              {actualQtyValue != null
                                ? actualQtyValue.toLocaleString(undefined, { maximumFractionDigits: 2 })
                                : "—"}
                              {partialFlag && (
                                <div className="text-xs text-red-600">
                                  Requested {quantityDisplay || "-"}
                                </div>
                              )}
                            </>
                          )}
                        </td>
                        <td className={`py-2 px-2 text-right ${actualTextClass}`}>
                          {formatCurrencyDisplay(derivedActual)}
                        </td>
                    <td className="py-2 px-2">
                      {canEditCondition ? (
                        <select
                          value={line.condition}
                          onChange={(e) => handleConditionChange(line.id, e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
                        >
                              {CONDITION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                CONDITION_CLASSES[conditionValue] ?? CONDITION_CLASSES.Pending
                              }`}
                            >
                              {getConditionLabel(conditionValue)}
                            </span>
                          )}
                        </td>
                        {showVendorReceipt && (
                          <td className="py-2 px-2 text-sm text-gray-700">
                            {metaSource.vendor && <div className="font-medium">{metaSource.vendor}</div>}
                            {(metaSource.vendorBank || metaSource.vendorAccount) && (
                              <div className="text-xs text-gray-500 space-x-1">
                                {metaSource.vendorBank && <span>Bank: {metaSource.vendorBank}</span>}
                                {metaSource.vendorAccount && <span>Acct: {metaSource.vendorAccount}</span>}
                              </div>
                            )}
                            {metaSource.receiptRef && <div className="text-xs text-gray-500">Ref: {metaSource.receiptRef}</div>}
                            {receiptHref ? (
                              <a
                                href={receiptHref}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs text-indigo-600 hover:underline"
                              >
                                {metaSource.receiptFilename ?? "View receipt"}
                              </a>
                            ) : (
                              <div className="text-xs text-gray-400">No receipt</div>
                            )}
                            <div className="mt-2 space-y-1">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                  RECEIPT_STATUS_CLASSES[receiptStatusValue]
                                }`}
                              >
                                {RECEIPT_STATUS_LABELS[receiptStatusValue]}
                              </span>
                              {followUp && <div className={`text-xs ${followUp.tone}`}>{followUp.text}</div>}
                              {receiptStatusValue === "non_receipt" && (
                                <div className="text-xs text-slate-600">Non-receipt purchase – finance verification required.</div>
                              )}
                              {receiptStatusValue !== "uploaded" && (
                                <div className="text-xs text-amber-600">
                                  Finance review required for this line.
                                </div>
                              )}
                            {canSeeFinanceNotes && (
                              <div className="space-y-1">
                                {showFinanceNoteInput ? (
                                  <textarea
                                    value={line.financeReceiptNote}
                                    onChange={(e) => handleFinanceReceiptNoteChange(line.id, e.target.value)}
                                    rows={2}
                                    className="w-full rounded-lg border px-2 py-1 text-sm"
                                    placeholder="Finance review notes"
                                  />
                                ) : financeNoteValue ? (
                                  <div className="text-xs text-gray-500">Finance note: {financeNoteValue}</div>
                                ) : (
                                  <div className="text-xs text-gray-400">Finance review pending</div>
                                )}
                              </div>
                            )}
                            </div>
                          </td>
                        )}
                        {showVendorReceipt && (
                          <td className="py-2 px-2 text-sm text-gray-600">
                            {metaSource.comment ? metaSource.comment : <span className="text-xs text-gray-400">—</span>}
                          </td>
                        )}
                        {currentRole === "LogisticsManager" && (
                          <td className="py-2 px-2 align-top text-sm text-gray-700">
                            <div className="flex flex-col gap-1">
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLineQaDecision((prev) => ({ ...prev, [line.id]: "accept" }))
                                  }
                                  className={`rounded px-2 py-1 text-xs border ${
                                    lineQaDecision[line.id] === "accept"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-gray-200 bg-white text-gray-700"
                                  }`}
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLineQaDecision((prev) => ({ ...prev, [line.id]: "reject" }));
                                    setRejectedQtyMap((prev) => ({
                                      ...prev,
                                      [line.id]: String(toNumberValue(displaySource.quantity) ?? line.quantity ?? 0),
                                    }));
                                  }}
                                  className={`rounded px-2 py-1 text-xs border ${
                                    lineQaDecision[line.id] === "reject"
                                      ? "border-rose-200 bg-rose-50 text-rose-700"
                                      : "border-gray-200 bg-white text-gray-700"
                                  }`}
                                >
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLineQaDecision((prev) => ({ ...prev, [line.id]: "partial" }))
                                  }
                                  className={`rounded px-2 py-1 text-xs border ${
                                    lineQaDecision[line.id] === "partial"
                                      ? "border-amber-200 bg-amber-50 text-amber-700"
                                      : "border-gray-200 bg-white text-gray-700"
                                  }`}
                                >
                                  Partial
                                </button>
                              </div>
                              {lineQaDecision[line.id] === "partial" && (
                                <input
                                  type="number"
                                  min={0}
                                  max={Number(displaySource.quantity) || undefined}
                                  step="0.01"
                                  value={rejectedQtyMap[line.id] ?? ""}
                                  onChange={(e) =>
                                    setRejectedQtyMap((prev) => ({ ...prev, [line.id]: e.target.value }))
                                  }
                                  className="w-28 rounded border px-2 py-1 text-xs"
                                  placeholder="Reject qty"
                                />
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    </Fragment>
                  );
                });
              })()}
                </tbody>
              </table>
            </div>
          )}

          {pricingError && (
            <div className="mt-2 text-xs text-rose-600">{pricingError}</div>
          )}

          {!restrictedView && (
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-gray-50 px-3 py-2">
                <div className="text-gray-500">Estimated Subtotal</div>
                <div className="font-semibold">
                  {hasEstimatedSubtotal
                    ? estimatedSubtotal.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : "-"}
                </div>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2">
                <div className="text-gray-500">Actual Subtotal</div>
                <div className="font-semibold">
                  {hasActualSubtotal
                    ? (actualSubtotal ?? actualSubtotalRaw)?.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : "-"}
                </div>
                {!hasActualSubtotal ? (
                  <div className="text-xs text-gray-400">Awaiting actual pricing updates</div>
                ) : (
                  <div className="text-xs text-red-600">Review actuals vs estimates for variations</div>
                )}
              </div>
            </div>
          )}
          {!restrictedView && partialSummary.length > 0 && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              <div className="font-semibold">Partial purchases</div>
              <ul className="mt-1 space-y-1">
                {partialSummary.map((item) => (
                  <li key={item.id}>
                    {item.item}: received {item.actual.toLocaleString(undefined, { maximumFractionDigits: 2 })} of{" "}
                    {item.requested.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Actions / Attachments / History */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {showApproval && (
            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="font-semibold mb-3">Approval</h3>
              <div className="space-y-3">
                <textarea
                  placeholder="Comment (optional)…"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => act("approve")}
                    className="flex-1 rounded-xl bg-gray-900 text-white px-3 py-2"
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => act("reject")}
                    className="flex-1 rounded-xl bg-rose-600 text-white px-3 py-2"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          )}

          {canViewPaymentSlip && (
            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2 xl:col-span-2 space-y-3">
              <h3 className="font-semibold">Payment Slips by Vendor</h3>
              <div className="space-y-3">
                {vendorEntries.map((entry) => {
                  const slip = getSlipForVendor(entry.vendorId, entry.name);
                  const uploadKey = entry.vendorId || entry.key;
                  const file = vendorSlipFiles[uploadKey] || null;
                  const captionVal = vendorSlipCaptions[uploadKey] || "";
                  return (
                    <div key={entry.key} className="rounded-lg border border-gray-100 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-sm text-gray-800">{entry.name || "Vendor"}</div>
                        {slip ? (
                          <div className="text-xs text-gray-500">Updated {new Date(slip.updatedAt).toLocaleString()}</div>
                        ) : (
                          <div className="text-xs text-gray-400">No slip uploaded</div>
                        )}
                      </div>
                      {slip ? (
                        <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                          <a href={resolveFileUrl(slip.url)} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline truncate">
                            {slip.original || slip.filename}
                          </a>
                          <div className="flex items-center gap-2">
                            <span className="text-gray-500 text-xs">{slip.caption || ""}</span>
                            {canUploadPaymentSlip && (
                              <button
                                onClick={() => setDeleteSlipTarget({ id: slip.id, label: entry.name || "Vendor" })}
                                className="text-xs text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      ) : null}
                      {canUploadPaymentSlip && (
                        <div className="mt-3 space-y-2">
                          <input
                            type="file"
                            onChange={(e) =>
                              setVendorSlipFiles((prev) => ({ ...prev, [uploadKey]: e.target.files?.[0] ?? null }))
                            }
                          />
                          <input
                            placeholder="Optional description"
                            className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
                            value={captionVal}
                            onChange={(e) =>
                              setVendorSlipCaptions((prev) => ({ ...prev, [uploadKey]: e.target.value }))
                            }
                          />
                          <button
                            onClick={() => uploadVendorSlip(uploadKey, entry.vendorId, entry.name)}
                            disabled={!file}
                            className="rounded-lg bg-gray-900 text-white px-3 py-1 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {slip ? "Replace slip" : "Upload slip"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {canUploadPaymentSlip && (
                <div className="rounded-lg border border-dashed border-gray-300 p-3 space-y-2">
                  <div className="font-semibold text-sm text-gray-800">Add slip for a new vendor</div>
                  <input
                    placeholder="Vendor name"
                    className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
                    value={newVendorName}
                    onChange={(e) => setNewVendorName(e.target.value)}
                  />
                  <input
                    type="file"
                    onChange={(e) => setNewVendorFile(e.target.files?.[0] ?? null)}
                  />
                  <input
                    placeholder="Optional description"
                    className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
                    value={newVendorCaption}
                    onChange={(e) => setNewVendorCaption(e.target.value)}
                  />
                  <button
                    onClick={() => uploadVendorSlip("new-vendor", undefined, newVendorName.trim())}
                    disabled={!newVendorName.trim() || !newVendorFile}
                    className="rounded-lg bg-gray-900 text-white px-3 py-1 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Upload slip
                  </button>
                </div>
              )}
            </div>
          )}
          {!restrictedView && (
            <>
              <div className="rounded-xl border border-gray-200 p-4">
                <h3 className="font-semibold mb-3">Goods Received Note</h3>
                {pr.grnNo ? (
                  <div className="space-y-1 text-sm">
                    <div>
                      <span className="text-gray-500">Number:</span>{" "}
                      <span className="font-medium text-gray-800">{pr.grnNo}</span>
                    </div>
                    {grnIssuedAt && (
                      <div>
                        <span className="text-gray-500">Received:</span>{" "}
                        <span className="text-gray-800">{grnIssuedAt}</span>
                      </div>
                    )}
                    {pr.grnIssuedBy && (
                      <div>
                        <span className="text-gray-500">Received by:</span>{" "}
                        <span className="text-gray-800">{pr.grnIssuedBy}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    Awaiting GRN. This note will populate automatically when goods are received into inventory.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-200 p-4">
                <h3 className="font-semibold mb-3">Stock Issue Voucher</h3>
                {pr.sivNo ? (
                  <div className="space-y-1 text-sm">
                    <div>
                      <span className="text-gray-500">Number:</span>{" "}
                      <span className="font-medium text-gray-800">{pr.sivNo}</span>
                    </div>
                    {sivIssuedAt && (
                      <div>
                        <span className="text-gray-500">Issued:</span>{" "}
                        <span className="text-gray-800">{sivIssuedAt}</span>
                      </div>
                    )}
                    {pr.sivIssuedBy && (
                      <div>
                        <span className="text-gray-500">Issued by:</span>{" "}
                        <span className="text-gray-800">{pr.sivIssuedBy}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    Awaiting issuance by Inventory. The SIV will appear here automatically once generated.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-200 p-4 md:col-span-2 xl:col-span-3">
                <h3 className="font-semibold mb-3">History</h3>
                <ul className="space-y-2 text-sm">
                  {(pr.approvals || []).map(h => (
                    <li key={h.id} className="rounded-lg bg-gray-50 px-3 py-2">
                      <div className="flex items-center justify-between">
                        <div className="font-medium">{h.role} → {h.action.toUpperCase()}</div>
                        <div className="text-gray-500">{new Date(h.createdAt).toLocaleString()}</div>
                      </div>
                      <div className="text-gray-600">From <b>{h.fromStage}</b> to <b>{h.toStage}</b></div>
                      {h.comment && <div className="text-gray-700 mt-1">{h.comment}</div>}
                    </li>
                  ))}
                  {!pr.approvals?.length && <li className="text-gray-500">No actions yet</li>}
                </ul>
              </div>
            </>
          )}
        </div>

        <button onClick={onClose} className="w-full rounded-xl border border-gray-300 py-2">Close</button>
      </div>

      {/* Delete payment slip confirmation */}
      {deleteSlipTarget && (
        <Modal open onClose={() => setDeleteSlipTarget(null)}>
          <div className="space-y-4">
            <div className="text-lg font-semibold text-gray-800">Remove payment slip</div>
            <p className="text-sm text-gray-600">
              Are you sure you want to remove the payment slip for <span className="font-semibold">{deleteSlipTarget.label}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteSlipTarget(null)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await deleteVendorSlip(deleteSlipTarget.id);
                  setDeleteSlipTarget(null);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Remove
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
