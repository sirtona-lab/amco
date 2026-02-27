import { API_BASE } from "./config";
import { authFetch } from "./http";
const API = API_BASE;

export type Vendor = {
  id: string;
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  category?: string | null;
  status?: string | null;
  notes?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UpsertVendorInput = {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  category?: string | null;
  status?: string | null;
  notes?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
};

async function http<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const res = await authFetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export async function listVendors(q?: string): Promise<Vendor[]> {
  const url = new URL(`${API}/vendors`);
  if (q) url.searchParams.set("q", q);
  return http<Vendor[]>(url.toString());
}

export async function getVendor(id: string): Promise<Vendor> {
  return http<Vendor>(`${API}/vendors/${id}`);
}

export async function createVendor(payload: UpsertVendorInput): Promise<Vendor> {
  return http<Vendor>(`${API}/vendors`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateVendor(id: string, payload: UpsertVendorInput): Promise<Vendor> {
  return http<Vendor>(`${API}/vendors/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteVendor(id: string): Promise<void> {
  await http(`${API}/vendors/${id}`, { method: "DELETE" });
}
