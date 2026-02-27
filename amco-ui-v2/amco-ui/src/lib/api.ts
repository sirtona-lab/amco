import { API_BASE } from "./config";
import { authFetch } from "./http";
const BASE = API_BASE;

export type PrLineInput = {
  itemType: string;
  unit: string;
  quantity: number;
  estimatedUnitPrice?: number | null;
};

export type CreatePrInput = {
  refNo: string;
  prDate: string; // YYYY-MM-DD
  purpose: string;
  lines: PrLineInput[];
};

export async function createPR(payload: CreatePrInput) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const r = await authFetch(`${BASE}/prs`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw await r.json().catch(() => new Error(r.statusText));
  return r.json() as Promise<{ id: string; refNo: string }>;
}

export async function uploadAttachment(prId: string, file: File, caption = '') {
  const fd = new FormData();
  fd.append('file', file);
  if (caption) fd.append('caption', caption);

  const r = await authFetch(`${BASE}/prs/${prId}/attachments`, {
    method: 'POST',
    body: fd,
  });
  if (!r.ok) throw await r.json().catch(() => new Error(r.statusText));
  return r.json();
}
