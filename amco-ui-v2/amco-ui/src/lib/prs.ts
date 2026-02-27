import { API_BASE } from "./config";
import { authFetch } from "./http";
const API = API_BASE;

const coerceNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "object" && value !== null) {
    const maybe = (value as any).toString?.();
    if (typeof maybe === "string" && maybe.trim()) {
      const parsed = Number(maybe);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
};

export type PRStage =
  | "Draft"
  | "OfficeProcurement"
  | "LogisticsManager"
  | "FinanceOfficer"
  | "InventoryManager"
  | "StoreKeeper"
  | "LogisticsOfficer"
  | "DeputyCEO"
  | "CEO"
  | "FinanceBudget"
  | "FieldProcurement"
  | "FinanceAdminReview"
  | "FinancePayment"
  | "QualityAssurance"
  | "GRN_Inventory"
  | "Rejected"
  | "ApprovedDone";

export type PurchaseRequisitionLine = {
  id: string;
  itemType: string;
  unit: string;
  quantity: number;
  estimatedUnitPrice: number | null;
  estimatedTotalPrice: number | null;
  actualUnitPrice: number | null;
  actualTotalPrice: number | null;
  note?: string | null;
  inventoryItemId?: string | null;
};

export type PurchaseRequisitionApproval = {
  id: string;
  role: string;
  action: string;
  comment?: string | null;
  fromStage?: PRStage | null;
  toStage: PRStage;
  createdAt: string;
};

export type PRWorkflow = "STANDARD" | "OFFICE";

export type PurchaseRequisition = {
  id: string;
  refNo: string;
  prDate: string;
  purpose?: string | null;
  stage: PRStage;
  workflow?: PRWorkflow;
  estSubtotal: number | null;
  actSubtotal: number | null;
  createdAt: string;
  updatedAt: string;
  sivNo?: string | null;
  sivIssuedAt?: string | null;
  sivIssuedBy?: string | null;
  grnNo?: string | null;
  grnIssuedAt?: string | null;
  grnIssuedBy?: string | null;
  materialRequest?: {
    id: string;
    refNo?: string | null;
    site?: string | null;
    requester?: string | null;
    purpose?: string | null;
    stage?: string | null;
  } | null;
  lines: PurchaseRequisitionLine[];
  approvals?: PurchaseRequisitionApproval[];
};

const normalizeLine = (line: any): PurchaseRequisitionLine => ({
  id: line.id,
  itemType: line.itemType,
  unit: line.unit,
  quantity: coerceNumber(line.quantity) ?? 0,
  estimatedUnitPrice: coerceNumber(line.estimatedUnitPrice),
  estimatedTotalPrice: coerceNumber(line.estimatedTotalPrice),
  actualUnitPrice: coerceNumber(line.actualUnitPrice),
  actualTotalPrice: coerceNumber(line.actualTotalPrice),
  note: line.note ?? null,
  inventoryItemId: line.inventoryItemId ?? null,
});

const normalizeApproval = (approval: any): PurchaseRequisitionApproval => ({
  id: approval.id,
  role: approval.role,
  action: approval.action,
  comment: approval.comment ?? null,
  fromStage: approval.fromStage ?? null,
  toStage: approval.toStage,
  createdAt: approval.createdAt,
});

const normalizePr = (pr: any): PurchaseRequisition => ({
  id: pr.id,
  refNo: pr.refNo,
  prDate: pr.prDate,
  purpose: pr.purpose ?? null,
  stage: pr.stage,
  workflow: pr.workflow ?? "STANDARD",
  estSubtotal: coerceNumber(pr.estSubtotal),
  actSubtotal: coerceNumber(pr.actSubtotal),
  createdAt: pr.createdAt,
  updatedAt: pr.updatedAt,
  sivNo: pr.sivNo ?? null,
  sivIssuedAt: pr.sivIssuedAt ?? null,
  sivIssuedBy: pr.sivIssuedBy ?? null,
  grnNo: pr.grnNo ?? null,
  grnIssuedAt: pr.grnIssuedAt ?? null,
  grnIssuedBy: pr.grnIssuedBy ?? null,
  materialRequest: pr.materialRequest
    ? {
        id: pr.materialRequest.id,
        refNo: pr.materialRequest.refNo ?? null,
        site: pr.materialRequest.site ?? null,
        requester: pr.materialRequest.requester ?? null,
        purpose: pr.materialRequest.purpose ?? null,
        stage: pr.materialRequest.stage ?? null,
      }
    : null,
  lines: Array.isArray(pr.lines) ? pr.lines.map(normalizeLine) : [],
  approvals: Array.isArray(pr.approvals) ? pr.approvals.map(normalizeApproval) : [],
});

export async function listPurchaseRequisitions(): Promise<PurchaseRequisition[]> {
  const res = await authFetch(`${API}/prs`);
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `Failed to load purchase requisitions (${res.status})`);
  }
  const raw = await res.json();
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizePr);
}

export function getEstimatedTotal(pr: PurchaseRequisition): number {
  if (pr.estSubtotal != null) return pr.estSubtotal;
  return pr.lines.reduce((sum, line) => sum + (line.estimatedTotalPrice ?? (line.estimatedUnitPrice ?? 0) * line.quantity), 0);
}

export function getActualTotal(pr: PurchaseRequisition): number {
  if (pr.actSubtotal != null) return pr.actSubtotal;
  return pr.lines.reduce((sum, line) => sum + (line.actualTotalPrice ?? (line.actualUnitPrice ?? 0) * line.quantity), 0);
}

export function deriveOrigin(pr: PurchaseRequisition): "Material Request" | "Direct PR" {
  return pr.materialRequest ? "Material Request" : "Direct PR";
}

export async function fetchNextPrReference(date?: string): Promise<string> {
  const url = new URL(`${API}/prs/next-ref`);
  if (date) url.searchParams.set("date", date);
  const res = await authFetch(url.toString());
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `Failed to fetch next reference (${res.status})`);
  }
  const data = await res.json();
  if (!data?.refNo) {
    throw new Error("Server did not return a reference number");
  }
  return data.refNo;
}
