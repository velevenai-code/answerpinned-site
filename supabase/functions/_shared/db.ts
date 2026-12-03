function serviceKey(): string {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return key;
}

export async function serviceFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = Deno.env.get("SUPABASE_URL");
  if (!base) throw new Error("SUPABASE_URL is not set.");
  const key = serviceKey();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(`${base}/rest/v1/${path}`, { ...init, headers });
}

export async function serviceJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await serviceFetch(path, init);
  const text = await res.text();
  if (!res.ok) {
    console.error("database error", res.status, path.split("?")[0]);
    throw new Error(`Database request failed (${res.status}).`);
  }
  if (!text) return null as T;
  return JSON.parse(text) as T;
}
