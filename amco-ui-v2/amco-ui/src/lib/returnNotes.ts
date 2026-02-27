import { API_BASE } from "./config";
import { authFetch } from "./http";

const API = `${API_BASE}/return-notes`;

export type ReturnLogisticsLabel = "REUSABLE" | "DAMAGED" | "DISPOSED";
export type ReturnNoteStatus = "PENDING_STORE_RECEIPT" | "PENDING_LOGISTICS_REVIEW" | "COMPLETED";
export type ReturnNoteReason = "DAMAGE" | "REUSE" | "SCRAP" | "DEMOLISH" | "MISSING" | "FIXED_ASSET";

export type ReturnNote = {
  id: string;
  refNo: string;
  itemDescription: string;
  returnedQuantity: string;
  confirmedQuantity?: string | null;
  reason: ReturnNoteReason;
  status: ReturnNoteStatus;
  requestorId: string;
  purchaseOrderRef?: string | null;
  logisticsLabel?: ReturnLogisticsLabel | null;
  logisticsApproval?: "APPROVED" | "REJECTED" | null;
  logisticsComment?: string | null;
  sentToFinance: boolean;
  createdAt: string;
  inventoryItem?: { id: string; nameAm: string | null; nameEn: string | null } | null;
  purchaseRequisition?: { id: string; refNo: string; purpose: string | null } | null;
};

type Query = {
  q?: string;
  status?: string;
  reason?: string;
  logisticsLabel?: string;
};

export async function listReturnNotes(query?: Query): Promise<ReturnNote[]> {
  const url = new URL(API);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
    });
  }

  const res = await authFetch(url.toString());
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(body || `Failed to load return notes (${res.status})`);
  }
  return res.json();
}

type CreateReturnNotePayload = {
  itemDescription: string;
  returnedQuantity: number;
  reason: ReturnNoteReason;
  requestorId: string;
  purchaseRequisitionId?: string;
  inventoryItemId?: string;
  purchaseOrderRef?: string;
  notes?: string;
};

export async function createReturnNote(payload: CreateReturnNotePayload): Promise<ReturnNote> {
  const res = await authFetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(body || `Failed to create return note (${res.status})`);
  }
  return res.json();
}
