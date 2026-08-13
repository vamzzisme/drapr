/**
 * Picks a chat-capable endpoint for text/vision calls.
 *
 * Primary: the Lovable AI gateway (available on Lovable hosting).
 * Fallback: the closet's own Gemini or OpenAI key from Settings, which keeps
 * these features alive on self-hosted deploys.
 */
export type ChatTarget = { endpoint: string; apiKey: string; model: string };

export async function resolveChatTarget(): Promise<ChatTarget> {
  const { requireClosetId } = await import("./closet.server");
  const { getAdmin } = await import("./db.server");
  const data = await (async () => {
    try {
      const closetId = await requireClosetId();
      const result = await getAdmin()
        .from("closet_ai_keys")
        .select("openai_key, gemini_key")
        .eq("closet_id", closetId)
        .maybeSingle();
      return result.data;
    } catch {
      return null;
    }
  })();

  const geminiKey = data?.gemini_key ?? process.env["GEMINI_API_KEY"] ?? null;
  const openaiKey = data?.openai_key ?? process.env["OPENAI_API_KEY"] ?? null;

  // The visitor's own key comes first; shared Lovable credits are the fallback.
  if (geminiKey) {
    return {
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: geminiKey,
      model: "gemini-flash-latest",
    };
  }
  if (openaiKey) {
    return {
      endpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: openaiKey,
      model: "gpt-4o-mini",
    };
  }

  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (lovableKey) {
    return {
      endpoint: "https://ai.gateway.lovable.dev/v1/chat/completions",
      apiKey: lovableKey,
      model: "google/gemini-2.5-flash",
    };
  }
  throw new Error("This needs a key — add your Gemini or OpenAI key in Settings");
}

export async function chatJson(
  target: ChatTarget,
  messages: Array<Record<string, unknown>>,
): Promise<string> {
  const response = await fetch(target.endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${target.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: target.model,
      messages,
      response_format: { type: "json_object" },
    }),
  });

  if (response.status === 429) throw new Error("The model is rate limited — try again shortly");
  if (response.status === 402) throw new Error("AI credits are exhausted for this workspace");
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`The model failed (${response.status}) — ${detail.slice(0, 180) || "no detail"}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = payload.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("The model returned nothing");
  return raw.startsWith("{") ? raw : (raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
}
