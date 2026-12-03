export async function stripeRequest(
  path: string,
  params?: URLSearchParams,
  method = "POST",
  idempotencyKey?: string,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  const key = Deno.env.get("STRIPE_SECRET_KEY") || "";
  if (!/^sk_test_|^rk_test_/.test(key)) {
    throw new Error("Stripe is not in test mode. Set a test secret key.");
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers,
    body: params ? params.toString() : undefined,
  });
  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}
