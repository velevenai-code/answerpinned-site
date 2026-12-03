export const DEFAULT_ORIGINS = [
  "https://answerpinned.com",
  "https://www.answerpinned.com",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

export function resolvePortalOrigin(origin, extra) {
  const allowed = new Set(DEFAULT_ORIGINS);
  if (extra) allowed.add(String(extra).replace(/\/$/, ""));
  const clean = String(origin || "").replace(/\/$/, "");
  if (allowed.has(clean)) return clean;
  return "https://answerpinned.com";
}
