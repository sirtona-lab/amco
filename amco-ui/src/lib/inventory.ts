import { API_BASE } from "./config";
import { authFetch } from "./http";
const API = API_BASE;

export type InventoryLocation = 'STORE' | 'WAREHOUSE_A' | 'WAREHOUSE_B' | 'SHOWROOM' | 'RECEIVING' | 'OFFICE';

export const INVENTORY_LOCATION_OPTIONS: ReadonlyArray<{ value: InventoryLocation; label: string }> = [
  { value: 'STORE', label: 'Store' },
  { value: 'WAREHOUSE_A', label: 'Warehouse A' },
  { value: 'WAREHOUSE_B', label: 'Warehouse B' },
  { value: 'SHOWROOM', label: 'Showroom' },
  { value: 'RECEIVING', label: 'Receiving Area' },
  { value: 'OFFICE', label: 'Office' },
];

export type InventoryItem = {
  id: string;
  code: string;
  nameAm: string;
  nameEn?: string | null;
  status?: string | null;
  isNew?: boolean | null;
  category?: string | null;
  unitEn: string;
  unitAm: string;
  minQty?: number | null;
  openingQty?: number | null;
  stock?: number | null;
  lastPurchasePrice?: number | null;
  location?: string | null;
  locationEnum?: InventoryLocation | null;
  notes?: string | null;
  imageUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  latestPricing?: {
    estimatedUnitPrice: number | null;
    estimatedAt: string | null;
    estimatedFrom: string | null;
    actualUnitPrice: number | null;
    actualAt: string | null;
    actualFrom: string | null;
  } | null;
};

export type InventoryImageUploadResponse = {
  url: string;
  filename: string;
  original: string;
  mimeType: string;
  size: number;
};

async function http<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await authFetch(url, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function listInventory(q?: string): Promise<InventoryItem[]> {
  const u = new URL(`${API}/inventory/items`);
  if (q) u.searchParams.set('q', q);
  return http<InventoryItem[]>(u.toString());
}

export async function createInventoryItem(payload: Partial<InventoryItem>) {
  return http<InventoryItem>(`${API}/inventory/items`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getInventoryItem(id: string) {
  return http<InventoryItem>(`${API}/inventory/items/${id}`);
}

export async function updateInventoryItem(id: string, payload: Partial<InventoryItem>) {
  return http<InventoryItem>(`${API}/inventory/items/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteInventoryItem(id: string) {
  return http<InventoryItem>(`${API}/inventory/items/${id}`, { method: 'DELETE' });
}

export async function uploadInventoryImage(file: File) {
  const fd = new FormData();
  fd.append('file', file);

  const res = await authFetch(`${API}/inventory/items/upload`, {
    method: 'POST',
    body: fd,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<InventoryImageUploadResponse>;
}

export function resolveInventoryImageUrl(imageUrl?: string | null) {
  if (!imageUrl) return null;
  if (/^(https?:|data:)/i.test(imageUrl)) return imageUrl;

  const normalized = imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`;
  const origin = API.replace(/\/api\/?$/, '').replace(/\/$/, '');
  return `${origin}${normalized}`;
}

export function formatInventoryLocation(value: { location?: string | null; locationEnum?: InventoryLocation | null }) {
  const direct = value.location?.trim();
  if (direct) return direct;
  if (value.locationEnum) {
    const option = INVENTORY_LOCATION_OPTIONS.find(o => o.value === value.locationEnum);
    return option?.label ?? value.locationEnum;
  }
  return null;
}

export type InventoryMovementRecord = {
  id: string;
  itemId?: string | null;
  date: string;
  type: string;
  department?: string | null;
  reference?: string | null;
  sku?: string | null;
  name: string;
  bin?: string | null;
  qtyIn?: number | null;
  qtyOut?: number | null;
  balance?: number | null;
  status?: string | null;
  createdAt?: string;
  updatedAt?: string;
  item?: {
    id: string;
    code: string | null;
    nameAm: string;
    nameEn: string | null;
    unitEn: string;
    unitAm: string;
    stock: number | null;
  } | null;
};

export type CreateInventoryMovementPayload = {
  itemId?: string;
  date?: string;
  type: string;
  department?: string | null;
  reference?: string | null;
  sku?: string | null;
  name: string;
  bin?: string | null;
  qtyIn?: number | null;
  qtyOut?: number | null;
  balance?: number | null;
  status?: string | null;
};

export type UpdateInventoryMovementPayload = Partial<CreateInventoryMovementPayload> & {
  itemId?: string | null;
};

export async function listInventoryMovements(params: {
  q?: string;
  type?: string;
  status?: string;
  department?: string;
  itemId?: string;
  from?: string;
  to?: string;
  take?: number;
} = {}): Promise<InventoryMovementRecord[]> {
  const url = new URL(`${API}/inventory/movements`);
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    url.searchParams.set(key, String(value));
  });
  const res = await authFetch(url.toString());
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json();
}

export async function createInventoryMovement(payload: CreateInventoryMovementPayload): Promise<InventoryMovementRecord> {
  const res = await authFetch(`${API}/inventory/movements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json();
}

export async function updateInventoryMovement(
  id: string,
  payload: UpdateInventoryMovementPayload,
): Promise<InventoryMovementRecord> {
  const res = await authFetch(`${API}/inventory/movements/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json();
}

export async function deleteInventoryMovement(id: string): Promise<void> {
  const res = await authFetch(`${API}/inventory/movements/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
}
