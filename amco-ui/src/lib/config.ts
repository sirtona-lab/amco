export const API_ROOT = (() => {
  if (import.meta.env.VITE_API_BASE) return import.meta.env.VITE_API_BASE;
  if (import.meta.env.DEV) return "http://localhost:3000";
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  return "http://localhost:3000";
})();

const normalizedRoot = API_ROOT.replace(/\/$/, "");
export const API_BASE = /\/api$/i.test(normalizedRoot) ? normalizedRoot : `${normalizedRoot}/api`;
