import { API_BASE } from "./config";
import { authFetch } from "./http";
const API = API_BASE;

export type MaterialRequestStage =
  | "Submitted"
  | "StoreReviewed"
  | "AwaitingLogistics"
  | "AwaitingPlantApproval"
  | "AwaitingProcurement"
  | "Completed"
  | "Cancelled";

export type MaterialRequestItem = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  note?: string | null;
  inventoryItemId?: string | null;
  inventoryItem?: {
    id: string;
    code?: string | null;
    nameAm?: string | null;
    nameEn?: string | null;
    unitEn?: string | null;
    unitAm?: string | null;
    status?: string | null;
    isNew?: boolean | null;
  } | null;
};

export type MaterialRequestApproval = {
  id: string;
  role: string;
  action: string;
  comment?: string | null;
  fromStage?: MaterialRequestStage | null;
  toStage: MaterialRequestStage;
  createdAt: string;
};

export type LinkedPurchaseRequisition = {
  id: string;
  refNo: string;
  stage: string;
  createdAt: string;
};

export type MaterialRequest = {
  id: string;
  refNo: string;
  site: string;
  requester: string;
  requesterRole?: string | null;
  purpose?: string | null;
  stage: MaterialRequestStage;
  triageNote?: string | null;
  createdAt: string;
  updatedAt: string;
  items: MaterialRequestItem[];
  approvals: MaterialRequestApproval[];
  purchaseRequisitions: LinkedPurchaseRequisition[];
};

type CreateMaterialRequestPayload = {
  site: string;
  requester: string;
  requesterRole?: string;
  purpose?: string;
  items: Array<{ name: string; quantity: number; unit: string; note?: string; inventoryItemId?: string }>;
};

type StoreReviewPayload =
  | { action: "store-review"; triageResult: "OK" | "OUT"; comment?: string }
  | {
      action: "store-review";
      triageResult: "PARTIAL";
      fulfilledItems: Array<{ id: string; quantity: number }>;
      comment?: string;
    };

type MaterialRequestActionPayload =
  | StoreReviewPayload
  | { action: "plant-approve"; comment?: string }
  | { action: "logistics-issue"; comment?: string }
  | { action: "initiate-pr"; comment?: string }
  | { action: "cancel"; comment?: string }
  | { action: "edit"; site?: string; requester?: string; purpose?: string; items?: Array<{ id?: string; name: string; quantity: number; unit: string; note?: string; inventoryItemId?: string | null }> };

async function http<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has("Content-Type") && !(init?.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const res = await authFetch(url, { ...init, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function listMaterialRequests(params?: {
  stage?: MaterialRequestStage;
  includeClosed?: boolean;
}) {
  const url = new URL(`${API}/material-requests`);
  if (params?.stage) url.searchParams.set("stage", params.stage);
  if (params?.includeClosed) url.searchParams.set("includeClosed", "true");
  return http<MaterialRequest[]>(url.toString());
}

export async function getMaterialRequest(id: string) {
  return http<MaterialRequest>(`${API}/material-requests/${id}`);
}

export async function createMaterialRequest(payload: CreateMaterialRequestPayload) {
  return http<MaterialRequest>(`${API}/material-requests`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function performMaterialRequestAction(
  id: string,
  payload: MaterialRequestActionPayload,
) {
  return http<MaterialRequest>(`${API}/material-requests/${id}/actions`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateMaterialRequest(
  id: string,
  payload: {
    site: string;
    requester: string;
    purpose?: string;
    items: Array<{ id?: string; name: string; quantity: number; unit: string; note?: string; inventoryItemId?: string | null }>;
  },
) {
  try {
    return await http<MaterialRequest>(`${API}/material-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Fallback to actions endpoint for environments without PATCH routing
    return performMaterialRequestAction(id, { action: "edit", ...payload });
  }
}
