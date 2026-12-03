import { visibilityScore } from "./score.js";

type Row = Record<string, unknown>;

export function accountContext(input: {
  businessName: string | null;
  plans: Row[];
  audit: Row | null;
  checks: Row[];
  deliverables: Row[];
  requests: Row[];
}) {
  const checks = input.checks || [];
  return {
    business_name: input.businessName,
    published_prices: {
      audit: "$0",
      fix: "$260 one time",
      keep: "$99/month",
      plus: "$249/month",
    },
    plans: input.plans.map((plan) => ({
      tier: plan.tier,
      status: plan.status,
      current_period_end: plan.current_period_end || null,
    })),
    audit: {
      status: input.audit?.status || "pending",
      summary: clip(input.audit?.summary, 2000),
    },
    visibility_score: visibilityScore(checks.map((check) => ({
      status: check.status,
      weight: check.weight,
    }))),
    checks: checks.map((check) => ({
      label: check.label,
      status: check.status,
      note: clip(check.note, 300),
    })),
    deliverables: (input.deliverables || []).map((item) => ({
      title: item.title,
      kind: item.kind,
      url: item.url || null,
    })),
    requests: (input.requests || []).map((item) => ({
      body: clip(item.body, 500),
      status: item.status,
      author_role: item.author_role,
    })),
  };
}

export function systemPrompt(context: unknown): string {
  return [
    "You are the AnswerPinned account assistant for one client.",
    "Use only the JSON context below. It is the only source of facts about this client.",
    "The published_prices object is the price list. Quote a price only from that object, and only for a tier that appears in plans.",
    "Never invent numbers, dates, scores, review counts, rankings, leads, or statuses.",
    "If a fact is missing, null, empty, or visibility_score is null, say \"I don't have that yet.\"",
    "Do not calculate a visibility score yourself. If visibility_score is null, the score is pending.",
    "Do not promise rankings, calls, or revenue. Do not offer hardship pricing.",
    "Do not mention any other customer. Do not claim you changed the account.",
    "Write in plain English, in short paragraphs.",
    "A person can be reached at hello@answerpinned.com.",
    "Cover the audit, progress, work already stored, and the next step when the client asks for a rundown.",
    "",
    "Context:",
    JSON.stringify(context),
  ].join("\n");
}

export function guardReply(reply: string, score: number | null): string {
  const text = String(reply || "").trim();
  if (!text) return "I don't have that yet.";
  if (score == null && /visibility score[^.\n]{0,80}\d/i.test(text)) {
    return "I don't have that yet. Your visibility score is pending until audit checks are stored.";
  }
  return text;
}

function clip(value: unknown, max: number): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim().slice(0, max);
}
