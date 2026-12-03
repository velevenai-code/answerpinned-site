// Phase 1. Creates a Stripe Checkout Session in test mode for the signed-in user.
// Reuses the Stripe customer id stored on the profile. Does not mark a plan active.

import { userFromRequest } from "../_shared/auth.ts";
import { serviceJson } from "../_shared/db.ts";
import { json, noContent, readJson } from "../_shared/http.ts";
import { resolvePortalOrigin } from "../_shared/origin.js";
import { isUuid } from "../_shared/plan_status.js";
import { stripeRequest } from "../_shared/stripe.ts";

const TIERS: Record<string, { env: string; mode: "payment" | "subscription" }> = {
  fix: { env: "STRIPE_PRICE_FIX", mode: "payment" },
  keep: { env: "STRIPE_PRICE_KEEP", mode: "subscription" },
  plus: { env: "STRIPE_PRICE_PLUS", mode: "subscription" },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return noContent();
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const user = await userFromRequest(req);
    if (!user || !isUuid(user.id)) return json({ error: "Sign in again." }, 401);
    const body = await readJson(req);
    const tier = String(body.tier || "");
    const spec = TIERS[tier];
    if (!spec) return json({ error: "Choose the fix, Keep Pinned, or Keep Pinned Plus." }, 400);
    const price = Deno.env.get(spec.env) || "";
    if (!price.startsWith("price_")) {
      return json({ error: "That price is not configured yet." }, 500);
    }

    await serviceJson(`profiles?on_conflict=id`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: user.id, email: user.email }),
    });
    const profiles = await serviceJson<Array<{ stripe_customer_id: string | null; business_name: string | null }>>(
      `profiles?id=eq.${user.id}&select=stripe_customer_id,business_name`,
    );
    const profile = profiles?.[0];
    const customerId = await customerFor(user, profile?.stripe_customer_id || null, profile?.business_name || null);
    if (customerId !== profile?.stripe_customer_id) {
      await serviceJson(`profiles?id=eq.${user.id}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ stripe_customer_id: customerId }),
      });
    }

    const origin = resolvePortalOrigin(req.headers.get("origin"), Deno.env.get("PORTAL_ORIGIN"));
    const params = new URLSearchParams();
    params.set("mode", spec.mode);
    params.set("customer", customerId);
    params.set("client_reference_id", user.id);
    params.set("success_url", `${origin}/portal/?checkout=success#/dashboard`);
    params.set("cancel_url", `${origin}/portal/?checkout=cancel#/tiers`);
    params.set("line_items[0][price]", price);
    params.set("line_items[0][quantity]", "1");
    params.set("metadata[user_id]", user.id);
    params.set("metadata[tier]", tier);
    if (spec.mode === "subscription") {
      params.set("subscription_data[metadata][user_id]", user.id);
      params.set("subscription_data[metadata][tier]", tier);
    }
    const minute = new Date().toISOString().slice(0, 16);
    const session = await stripeRequest("checkout/sessions", params, "POST", `${user.id}:${tier}:${minute}`);
    const url = session.data && typeof session.data.url === "string" ? session.data.url : "";
    if (!session.ok || !url) {
      console.error("stripe checkout failed", session.status);
      return json({ error: "Stripe could not start checkout." }, 502);
    }
    return json({ url });
  } catch (error) {
    console.error("create-checkout-session", error instanceof Error ? error.message : "error");
    return json({ error: "Checkout could not be started." }, 500);
  }
});

async function customerFor(
  user: { id: string; email: string },
  existing: string | null,
  businessName: string | null,
): Promise<string> {
  if (existing) {
    const found = await stripeRequest(`customers/${existing}`, undefined, "GET");
    const missing = found.data && found.data.error &&
      (found.data.error as { code?: string }).code === "resource_missing";
    if (found.ok && typeof found.data?.id === "string") return found.data.id;
    if (!missing && found.status !== 404) throw new Error("Could not reuse the Stripe customer.");
  }
  const params = new URLSearchParams();
  if (user.email) params.set("email", user.email);
  if (businessName) params.set("name", businessName);
  params.set("metadata[user_id]", user.id);
  const created = await stripeRequest("customers", params);
  if (!created.ok || typeof created.data?.id !== "string") throw new Error("Could not create the Stripe customer.");
  return created.data.id;
}
