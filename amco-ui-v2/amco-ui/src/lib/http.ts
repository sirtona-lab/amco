type StoredUser = {
  id?: string;
  role?: string;
  site?: string;
};

function readStoredUser(): StoredUser | null {
  try {
    const raw = localStorage.getItem("amco.auth.user");
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

export function buildAuthHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init ?? undefined);
  const user = typeof window !== "undefined" ? readStoredUser() : null;
  if (user?.role) headers.set("X-AMCO-ROLE", user.role);
  if (user?.id) headers.set("X-AMCO-USER-ID", user.id);
  if (user?.site) headers.set("X-AMCO-SITE", user.site);
  return headers;
}

export function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = buildAuthHeaders(init.headers);
  return fetch(input, {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
  });
}
