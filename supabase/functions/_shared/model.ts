// Provider-agnostic chat adapter for the phase 1b assistant.
// Default is an OpenAI-compatible Chat Completions endpoint, so the same
// code talks to OpenAI, Groq, or any other host that implements that API.
// Gemini is a second adapter selected with MODEL_PROVIDER=gemini.
//
// Default model: gpt-5-nano on https://api.openai.com/v1
// Published OpenAI standard prices on 2026-12-03: $0.05 / 1M input tokens,
// $0.40 / 1M output tokens. A typical grounded reply here is about 2,000
// input tokens and 400 output tokens, which is about $0.00026, or about
// $0.26 per 1,000 messages. Recheck the provider's pricing page before launch.
// A cheaper OpenAI-compatible option is Groq openai/gpt-oss-20b
// (MODEL_BASE_URL=https://api.groq.com/openai/v1, MODEL_NAME=openai/gpt-oss-20b).

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type Completion = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  provider: string;
  model: string;
};

export async function completeChat(messages: ChatMessage[]): Promise<Completion> {
  const provider = (Deno.env.get("MODEL_PROVIDER") || "openai-compatible").toLowerCase();
  if (provider === "gemini") return completeGemini(messages);
  return completeOpenAICompatible(messages);
}

async function completeOpenAICompatible(messages: ChatMessage[]): Promise<Completion> {
  const key = Deno.env.get("MODEL_API_KEY") || "";
  if (!key) throw new Error("MODEL_API_KEY is not set.");
  const base = (Deno.env.get("MODEL_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = Deno.env.get("MODEL_NAME") || "gpt-5-nano";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 500,
      messages,
    }),
  });
  if (!res.ok) {
    console.error("model error", res.status, "openai-compatible");
    throw new Error("The model request failed.");
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("The model returned an empty reply.");
  return {
    text: text.trim(),
    inputTokens: Number(data?.usage?.prompt_tokens || 0),
    outputTokens: Number(data?.usage?.completion_tokens || 0),
    provider: "openai-compatible",
    model,
  };
}

async function completeGemini(messages: ChatMessage[]): Promise<Completion> {
  const key = Deno.env.get("MODEL_API_KEY") || "";
  if (!key) throw new Error("MODEL_API_KEY is not set.");
  const model = Deno.env.get("MODEL_NAME") || "gemini-2.5-flash";
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const contents = messages.filter((message) => message.role !== "system").map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: { temperature: 0.2, maxOutputTokens: 500 },
    }),
  });
  if (!res.ok) {
    console.error("model error", res.status, "gemini");
    throw new Error("The model request failed.");
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim();
  if (!text) throw new Error("The model returned an empty reply.");
  return {
    text,
    inputTokens: Number(data?.usageMetadata?.promptTokenCount || 0),
    outputTokens: Number(data?.usageMetadata?.candidatesTokenCount || 0),
    provider: "gemini",
    model,
  };
}
