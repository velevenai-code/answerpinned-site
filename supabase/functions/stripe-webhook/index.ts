// Phase 1. Verifies the Stripe signature and marks the matching plan active,
// past_due, or canceled. Test mode and live mode both sign this way; the
// checkout function refuses live secret keys. Point this endpoint at the
// test-mode webhook until go-live.

import { serviceJson } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import { invoiceSubscriptionId, isUuid, mapSubscriptionStatus, stripeId } from "../_shared/plan_status.js";
import { verifyStripeSignature } from "../_shared/stripe_signature.js";

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
]);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  if (!secret) return json({ error: "Webhook secret is not set." }, 500);
  const raw = await req.text();
  const header = req.headers.get("stripe-signature") || "";
  const valid = await verifyStripeSignature(raw, header, secret);
  if (!valid) return json({ error: "Invalid signature." }, 400);
  let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid payload." }, 400);
  }
  if (!event.id || !event.type) return json({ error: "Invalid event." }, 400);
  if (!HANDLED.has(event.type)) return json({ received: true, ignored: true });
  try {
    const seen = await serviceJson<Array<{ id: string }>>(
      `stripe_events?id=eq.${encodeURIComponent(event.id)}&select=id`,
    );
    if (seen?.length) return json({ received: true, duplicate: true });
    const object = event.data?.object || {};
    if (event.type === "checkout.session.completed") await onCheckout(object);
    if (event.type === "customer.subscription.updated") await onSubscription(object, false);
    if (event.type === "customer.subscription.deleted") await onSubscription(object, true);
    if (event.type === "invoice.payment_failed") await onPaymentFailed(object);
    await serviceJson("stripe_events", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ id: event.id, type: event.type }),
    });
    return json({ received: true });
  } catch (error) {
    console.error("stripe-webhook", event.type, error instanceof Error ? error.message : "error");
    return json({ error: "Webhook handler failed." }, 500);
  }
});

async function onCheckout(session: Record<string, unknown>) {
  const metadata = (session.metadata || {}) as Record<string, string>;
  const userId = metadata.user_id || String(session.client_reference_id || "");
  const tier = metadata.tier;
  if (!isUuid(userId) || !["fix", "keep", "plus"].includes(tier)) {
    throw new Error("Checkout session is missing the account or tier.");
  }
  let status = "pending";
  const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
  if (session.mode === "payment") status = session.payment_status === "paid" ? "active" : "pending";
  else if (paid) status = "active";
  const customerId = stripeId(session.customer);
  await upsertPlan({
    user_id: userId,
    tier,
    status,
    stripe_customer_id: customerId,
    stripe_subscription_id: stripeId(session.subscription),
    stripe_checkout_session_id: typeof session.id === "string" ? session.id : null,
    stripe_price_id: null,
  });
  if (customerId) await rememberCustomer(userId, customerId);
}

async function onSubscription(subscription: Record<string, unknown>, deleted: boolean) {
  const metadata = (subscription.metadata || {}) as Record<string, string>;
  const status = deleted ? "canceled" : mapSubscriptionStatus(String(subscription.status || ""));
  const subscriptionId = stripeId(subscription.id) || (typeof subscription.id === "string" ? subscription.id : "");
  const period = periodEnd(subscription);
  const customerId = stripeId(subscription.customer);
  if (isUuid(metadata.user_id) && ["fix", "keep", "plus"].includes(metadata.tier)) {
    await upsertPlan({
      user_id: metadata.user_id,
      tier: metadata.tier,
      status,
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId || null,
      current_period_end: period,
    });
    if (customerId) await rememberCustomer(metadata.user_id, customerId);
    return;
  }
  if (!subscriptionId) throw new Error("Subscription event has no id.");
  const rows = await serviceJson<Array<{ user_id: string }>>(
    `plans?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status, current_period_end: period }),
    },
  );
  if (!rows?.length) throw new Error("No plan matches that subscription yet.");
}

async function onPaymentFailed(invoice: Record<string, unknown>) {
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId) throw new Error("Invoice has no subscription.");
  const rows = await serviceJson<Array<{ user_id: string }>>(
    `plans?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "past_due" }),
    },
  );
  if (!rows?.length) throw new Error("No plan matches that invoice yet.");
}

async function upsertPlan(row: Record<string, unknown>) {
  await serviceJson("plans?on_conflict=user_id,tier", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
}

async function rememberCustomer(userId: string, customerId: string) {
  await serviceJson(`profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ stripe_customer_id: customerId }),
  });
}

function periodEnd(subscription: Record<string, unknown>): string | null {
  const direct = subscription.current_period_end;
  const items = subscription.items as { data?: Array<{ current_period_end?: number }> } | undefined;
  const seconds = typeof direct === "number" ? direct : items?.data?.[0]?.current_period_end;
  if (typeof seconds !== "number") return null;
  return new Date(seconds * 1000).toISOString();
}
