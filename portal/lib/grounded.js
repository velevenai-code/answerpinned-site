// Phase 1b demo assistant.
// Answers only from the account context it is given. It does not invent numbers.

import { visibilityScore } from "./score.js";
import { PLANS, planStatusLabel, auditStatusLabel, primaryPlan } from "./plans.js";

export function buildAccountContext(account) {
  const checks = account?.checks || [];
  const plans = account?.plans || [];
  const deliverables = account?.deliverables || [];
  const requests = account?.requests || [];
  return {
    business_name: account?.businessName || null,
    plans: plans.map(describePlan),
    primary_plan: describePlan(primaryPlan(plans)),
    audit: {
      status: account?.audit?.status || "pending",
      status_label: auditStatusLabel(account?.audit?.status),
      summary: account?.audit?.summary || null,
    },
    visibility_score: visibilityScore(checks),
    checks: checks.map((check) => ({
      label: check.label,
      status: check.status,
      note: check.note || null,
    })),
    deliverables: deliverables.map((item) => ({
      title: item.title,
      kind: item.kind,
      url: item.url || null,
    })),
    requests: requests.map((item) => ({
      body: item.body,
      status: item.status,
      author_role: item.author_role,
    })),
  };
}

function describePlan(plan) {
  if (!plan) return null;
  const published = PLANS[plan.tier];
  return {
    tier: plan.tier,
    name: published?.name || plan.tier,
    published_price: published?.priceLabel || null,
    cadence: published?.cadence || "",
    status: plan.status,
    status_label: planStatusLabel(plan.status),
  };
}

export function answerFromContext(question, ctx) {
  const q = String(question || "").trim().toLowerCase();
  if (!q || /rundown|summary|where do i stand|next step|what.s next|whats next|progress/.test(q)) {
    return rundown(ctx);
  }
  if (/rank|ranking|leads|revenue|guarantee|how many (calls|customers|jobs)|roi|page one/.test(q)) {
    return "I don't have that yet. Nothing stored on your account includes rankings, leads, or revenue. AnswerPinned does not guarantee those.";
  }
  if (/score|out of 100/.test(q)) return scoreSentence(ctx);
  if (/deliverable|screenshot|report|files?\b|links?\b/.test(q)) return deliverableSentence(ctx);
  if (/request|hours|promo|promotion|change/.test(q)) return requestSentence(ctx);
  if (/plan|price|subscription|tier|what am i on|what do i pay|249|99|260/.test(q)) return planSentence(ctx);
  if (/audit/.test(q)) return auditSentence(ctx);
  return rundown(ctx);
}

function scoreSentence(ctx) {
  if (ctx.visibility_score == null) {
    return "I don't have that yet. Your visibility score is pending until audit checks are stored.";
  }
  return `Your visibility score is ${ctx.visibility_score} out of 100. That number is calculated only from the audit checks stored on your account.`;
}

function deliverableSentence(ctx) {
  if (!ctx.deliverables.length) return "I don't have that yet. No deliverables are stored on your account.";
  return "Deliverables stored on your account:\n" + ctx.deliverables.map((item) => `• ${item.title}`).join("\n");
}

function requestSentence(ctx) {
  if (!ctx.requests.length) return "I don't have that yet. No change requests are stored on your account.";
  return "Change requests stored on your account:\n" + ctx.requests.map((item) => `• ${item.body} (${item.status})`).join("\n");
}

function planSentence(ctx) {
  if (!ctx.primary_plan) return "I don't have that yet. No plan is stored on your account.";
  const plan = ctx.primary_plan;
  const price = plan.published_price ? ` The published price is ${plan.published_price}${plan.cadence}.` : "";
  return `Your plan is ${plan.name}. Status: ${plan.status_label}.${price}`;
}

function auditSentence(ctx) {
  const bits = [`Audit status: ${ctx.audit.status_label}.`];
  if (ctx.audit.summary) bits.push(ctx.audit.summary);
  else bits.push("I don't have a written audit summary yet.");
  bits.push(scoreSentence(ctx));
  return bits.join(" ");
}

export function rundown(ctx) {
  const bits = [];
  if (!ctx.primary_plan) bits.push("Plan: none stored yet. Next step: choose a tier.");
  else bits.push(`Plan: ${ctx.primary_plan.name}. Status: ${ctx.primary_plan.status_label}.`);
  bits.push(`Audit: ${ctx.audit.status_label}.`);
  if (ctx.audit.summary) bits.push(ctx.audit.summary);
  else bits.push("Audit summary: I don't have that yet.");
  if (ctx.visibility_score == null) bits.push("Visibility score: pending. I don't have that yet.");
  else bits.push(`Visibility score: ${ctx.visibility_score} out of 100, from stored audit checks only.`);
  const passed = ctx.checks.filter((check) => check.status === "pass").length;
  const failed = ctx.checks.filter((check) => check.status === "fail").length;
  const openChecks = ctx.checks.length - passed - failed;
  if (!ctx.checks.length) bits.push("Audit checks stored: none.");
  else bits.push(`Audit checks stored: ${passed} passed, ${failed} failed, ${openChecks} not checked yet.`);
  if (!ctx.deliverables.length) bits.push("Work delivered: I don't have that yet. No deliverables are stored.");
  else bits.push("Work delivered: " + ctx.deliverables.map((item) => item.title).join(", ") + ".");
  const open = ctx.requests.filter((item) => item.status === "open").length;
  if (!ctx.requests.length) bits.push("Change requests: none stored.");
  else bits.push(`Change requests: ${ctx.requests.length} stored, ${open} still open for staff review.`);
  if (ctx.primary_plan?.status === "past_due") {
    bits.push("Next step: the last payment failed. Use the link in your Stripe receipt to update the card, or email hello@answerpinned.com.");
  } else if (!ctx.primary_plan) {
    bits.push("Next step: choose a tier. The free audit does not need a payment.");
  } else if ((ctx.audit.status || "pending") !== "complete") {
    bits.push("Next step: the audit is not marked complete yet. You can still send hours, promos, or other changes in the request box. A person reviews those.");
  } else if (!ctx.deliverables.length) {
    bits.push("Next step: deliverables show up here when they are added. Email hello@answerpinned.com if you expected one already.");
  } else {
    bits.push("Next step: open the deliverables above. Send a change request if hours, a promo, or a listing still needs a correction.");
  }
  return bits.join("\n\n");
}
