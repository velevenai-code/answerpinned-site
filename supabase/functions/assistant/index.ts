// Phase 1b. Answers from the signed-in client's own rows only.
// The model key stays in Supabase secrets. Demo mode never calls this.

import { accountContext, guardReply, systemPrompt } from "../_shared/assistant_prompt.ts";
import { userFromRequest } from "../_shared/auth.ts";
import { serviceJson } from "../_shared/db.ts";
import { json, noContent, readJson } from "../_shared/http.ts";
import { completeChat } from "../_shared/model.ts";
import { isUuid } from "../_shared/plan_status.js";

const DEFAULT_LIMIT = 40;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return noContent();
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const user = await userFromRequest(req);
    if (!user || !isUuid(user.id)) return json({ error: "Sign in again." }, 401);
    if (!Deno.env.get("MODEL_API_KEY")) {
      return json({ error: "The assistant is not configured yet.", code: "assistant_unconfigured" }, 503);
    }
    const body = await readJson(req);
    const message = String(body.message || "").trim();
    if (!message) return json({ error: "Type a question first." }, 400);
    if (message.length > 2000) return json({ error: "Keep the question under 2,000 characters." }, 400);

    const limit = positiveInt(Deno.env.get("ASSISTANT_MONTHLY_MESSAGE_LIMIT"), DEFAULT_LIMIT);
    const period = utcMonthStart();
    const usageRows = await serviceJson<Array<{ message_count: number; input_tokens: number; output_tokens: number }>>(
      `assistant_usage?user_id=eq.${user.id}&period_start=eq.${period}&select=message_count,input_tokens,output_tokens`,
    );
    const usage = usageRows?.[0];
    const used = usage?.message_count || 0;
    if (used >= limit) {
      return json({
        error: `You've used ${used} of ${limit} assistant messages this month. Email hello@answerpinned.com if you need a person.`,
        code: "limit",
        used,
        limit,
      }, 429);
    }

    const [profiles, plans, audits, checks, deliverables, requests, history] = await Promise.all([
      serviceJson<Array<{ business_name: string | null }>>(`profiles?id=eq.${user.id}&select=business_name`),
      serviceJson<Array<Record<string, unknown>>>(`plans?user_id=eq.${user.id}&select=tier,status,current_period_end`),
      serviceJson<Array<Record<string, unknown>>>(`audits?user_id=eq.${user.id}&select=status,summary`),
      serviceJson<Array<Record<string, unknown>>>(`audit_checks?user_id=eq.${user.id}&select=label,status,weight,note`),
      serviceJson<Array<Record<string, unknown>>>(`deliverables?user_id=eq.${user.id}&select=title,kind,url&order=created_at.desc&limit=20`),
      serviceJson<Array<Record<string, unknown>>>(`requests?user_id=eq.${user.id}&select=body,status,author_role&order=created_at.desc&limit=20`),
      serviceJson<Array<{ role: "user" | "assistant"; content: string }>>(
        `assistant_messages?user_id=eq.${user.id}&select=role,content&order=created_at.desc&limit=8`,
      ),
    ]);
    const context = accountContext({
      businessName: profiles?.[0]?.business_name || null,
      plans: plans || [],
      audit: audits?.[0] || null,
      checks: checks || [],
      deliverables: (deliverables || []).slice().reverse(),
      requests: (requests || []).slice().reverse(),
    });
    const prior = (history || []).slice().reverse().filter((item) => item.role === "user" || item.role === "assistant");
    const completion = await completeChat([
      { role: "system", content: systemPrompt(context) },
      ...prior,
      { role: "user", content: message },
    ]);
    const reply = guardReply(completion.text, context.visibility_score);
    await serviceJson("assistant_messages", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify([
        { user_id: user.id, role: "user", content: message },
        {
          user_id: user.id,
          role: "assistant",
          content: reply,
          input_tokens: completion.inputTokens,
          output_tokens: completion.outputTokens,
        },
      ]),
    });
    await serviceJson("assistant_usage?on_conflict=user_id,period_start", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: user.id,
        period_start: period,
        message_count: used + 1,
        input_tokens: (usage?.input_tokens || 0) + completion.inputTokens,
        output_tokens: (usage?.output_tokens || 0) + completion.outputTokens,
      }),
    });
    return json({
      reply,
      usage: { used: used + 1, limit, period },
    });
  } catch (error) {
    console.error("assistant", error instanceof Error ? error.message : "error");
    return json({ error: "The assistant could not answer just now." }, 502);
  }
});

function utcMonthStart(): string {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-01`;
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}
