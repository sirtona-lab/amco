import { API_BASE } from "./config";
import { authFetch } from "./http";

const API = API_BASE;

export type MaterialRequestSide = "OPERATION" | "OFFICE";
export type MaterialRequestStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "SENT_TO_STORE"
  | "IN_STOCK_CHECK"
  | "PARTIALLY_FULFILLABLE"
  | "SIV_CREATED"
  | "ISSUED"
  | "CLOSED";

export type SivStatus = "DRAFT" | "ISSUED";

export type MrfItem = {
  id: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  issuedQty?: string | null;
  availableQty?: string | null;
  remarks?: string | null;
  stockNote?: string | null;
  inventoryItemId?: string | null;
};

export type MrStatusLog = {
  id: string;
  action: string;
  fromStatus?: MaterialRequestStatus | null;
  toStatus: MaterialRequestStatus;
  notes?: string | null;
  actorRole?: string | null;
  createdAt: string;
};

export type StockIssueItem = {
  id: string;
  mrfItemId?: string | null;
  inventoryItemId?: string | null;
  itemName: string;
  unit: string;
  issuedQty: string;
  requestedQty?: string | null;
};

export type StockIssueVoucher = {
  id: string;
  sivNumber: string;
  mrfId: string;
  issuedToName: string;
  issuedBy: string;
  issueDate?: string | null;
  status: SivStatus;
  sentToFinanceAt?: string | null;
  sentToDepartmentAt?: string | null;
  items: StockIssueItem[];
  mrf?: MaterialRequestForm;
};

export type MaterialRequestForm = {
  id: string;
  requestorName: string;
  requestorDepartment: string;
  requestDate: string;
  neededByDate?: string | null;
  requestSide: MaterialRequestSide;
  status: MaterialRequestStatus;
  createdById?: string | null;
  approvedByRole?: string | null;
  sentToStoreAt?: string | null;
  closedAt?: string | null;
  items: MrfItem[];
  statusLogs: MrStatusLog[];
  sivs: StockIssueVoucher[];
};

type HttpInit = RequestInit & { skipJson?: boolean };

async function http<T>(url: string, init?: HttpInit): Promise<T> {
  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has("Content-Type") && !(init?.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const res = await authFetch(url, { ...init, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `HTTP ${res.status}`);
  }
  if ((init as any)?.skipJson) return null as unknown as T;
  return res.json();
}

export async function listMrfs(params?: { status?: MaterialRequestStatus }) {
  const url = new URL(`${API}/material-request-forms`);
  if (params?.status) url.searchParams.set("status", params.status);
  return http<MaterialRequestForm[]>(url.toString());
}

export async function getMrf(id: string) {
  return http<MaterialRequestForm>(`${API}/material-request-forms/${id}`);
}

export async function createMrf(payload: {
  requestorName: string;
  requestorDepartment: string;
  requestSide: MaterialRequestSide;
  requestDate?: string;
  neededByDate?: string;
  submit?: boolean;
  items: Array<{ itemName: string; unit: string; requestedQty: number; remarks?: string; inventoryItemId?: string }>;
}) {
  return http<MaterialRequestForm>(`${API}/material-request-forms`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitMrf(id: string) {
  return http<MaterialRequestForm>(`${API}/material-request-forms/${id}/submit`, {
    method: "POST",
  });
}

export async function approveMrf(
  id: string,
  payload: { decision: "APPROVE" | "REJECT"; comment?: string },
) {
  return http<MaterialRequestForm>(`${API}/material-request-forms/${id}/approve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function stockCheckMrf(id: string, payload: { note?: string }) {
  return http<MaterialRequestForm>(`${API}/material-request-forms/${id}/stock-check`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createSiv(
  id: string,
  payload: { issuedToName: string; items: Array<{ mrfItemId: string; issuedQty: number }>; note?: string },
) {
  return http<{ id: string; sivNumber: string; items: StockIssueItem[] }>(
    `${API}/material-request-forms/${id}/siv`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function finalizeSiv(
  id: string,
  sivId: string,
  payload: { note?: string; notifyFinance?: boolean; notifyDepartment?: boolean },
) {
  return http<MaterialRequestForm>(
    `${API}/material-request-forms/${id}/siv/${sivId}/finalize`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function listSivs() {
  return http<StockIssueVoucher[]>(`${API}/material-request-forms/sivs/list/all`);
}

export async function getSiv(id: string) {
  return http<StockIssueVoucher>(`${API}/material-request-forms/sivs/${id}`);
}

export async function resendSiv(
  id: string,
  payload: { notifyFinance?: boolean; notifyDepartment?: boolean } = {},
) {
  return http<StockIssueVoucher>(`${API}/material-request-forms/sivs/${id}/resend`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
