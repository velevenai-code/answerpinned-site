import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { resolvePortalOrigin } from "../../supabase/functions/_shared/origin.js";
import { invoiceSubscriptionId, isUuid, mapSubscriptionStatus } from "../../supabase/functions/_shared/plan_status.js";
import { verifyStripeSignature } from "../../supabase/functions/_shared/stripe_signature.js";

test("accepts a fresh Stripe signature and rejects tampering", async () => {
  const secret = "whsec_test_secret";
  const raw = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  const header = `t=${timestamp},v1=${signature}`;
  assert.equal(await verifyStripeSignature(raw, header, secret), true);
  assert.equal(await verifyStripeSignature(raw + " ", header, secret), false);
  assert.equal(await verifyStripeSignature(raw, `t=${timestamp},v1=${"0".repeat(signature.length)}`, secret), false);
  assert.equal(await verifyStripeSignature(raw, `t=${timestamp - 1000},v1=${signature}`, secret), false);
});

test("subscription status and invoice ids map without guessing a tier", () => {
  assert.equal(mapSubscriptionStatus("active"), "active");
  assert.equal(mapSubscriptionStatus("past_due"), "past_due");
  assert.equal(mapSubscriptionStatus("canceled"), "canceled");
  assert.equal(mapSubscriptionStatus("incomplete_expired"), "inactive");
  assert.equal(invoiceSubscriptionId({ subscription: "sub_123" }), "sub_123");
  assert.equal(invoiceSubscriptionId({ parent: { subscription_details: { subscription: "sub_456" } } }), "sub_456");
  assert.equal(isUuid("11111111-1111-4111-8111-111111111111"), true);
  assert.equal(isUuid("not-a-user"), false);
});

test("checkout may return only to known portal origins", () => {
  assert.equal(resolvePortalOrigin("http://localhost:8080", ""), "http://localhost:8080");
  assert.equal(resolvePortalOrigin("https://evil.example", ""), "https://answerpinned.com");
  assert.equal(resolvePortalOrigin("https://preview.example", "https://preview.example"), "https://preview.example");
});
