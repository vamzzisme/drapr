/**
 * Picks a chat-capable endpoint for text/vision calls.
 *
 * Primary: the Lovable AI gateway (available on Lovable hosting).
 * Fallback: the closet's own Gemini or OpenAI key from Settings, which keeps
 * these features alive on self-hosted deploys.
 */
export type ChatTarget = { endpoint: string; apiKey: string; models: string[] };

/**
 * Tried in order. Google retires model ids without notice and overloads the
 * free tier in bursts, so a single pinned id turns a routine 503 into a failed
 * tag - the list is what keeps tagging working once a photo is ready.
 */
const GEMINI_CHAT_MODELS = [
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-3.6-flash",
  "gemini-flash-lite-latest",
];

/** Lite first: for quick, frequent text-only calls like live outfit feedback. */
const GEMINI_FAST_MODELS = ["gemini-flash-lite-latest", ...GEMINI_CHAT_MODELS.slice(0, -1)];

/** "smart" is the full model list (tagging, stylist); "fast" leads with the lite model. */
export type ChatTier = "smart" | "fast";

export async function resolveChatTarget(tier: ChatTier = "smart"): Promise<ChatTarget> {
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
      models: tier === "fast" ? GEMINI_FAST_MODELS : GEMINI_CHAT_MODELS,
    };
  }
  if (openaiKey) {
    return {
      endpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: openaiKey,
      models: ["gpt-4o-mini"],
    };
  }

  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (lovableKey) {
    return {
      endpoint: "https://ai.gateway.lovable.dev/v1/chat/completions",
      apiKey: lovableKey,
      models: ["google/gemini-2.5-flash", "google/gemini-3.5-flash"],
    };
  }
  throw new Error("This needs a key - add your Gemini or OpenAI key in Settings");
}

/** A retired id (404) or an overloaded one (429/503) is worth another model. */
function isWorthAnotherModel(status: number): boolean {
  return status === 404 || status === 429 || status === 503;
}

export async function chatJson(
  target: ChatTarget,
  messages: Array<Record<string, unknown>>,
): Promise<string> {
  let response: Response | null = null;
  let lastStatus = 0;
  let lastDetail = "";

  for (const model of target.models) {
    // One quick retry first: free-tier overload is usually a passing spike.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const result = await fetch(target.endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${target.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, response_format: { type: "json_object" } }),
      });
      if (result.ok) {
        response = result;
        break;
      }
      lastStatus = result.status;
      lastDetail = await result.text().catch(() => "");
      // Out of credit is a billing state, not a hiccup - stop immediately.
      if (result.status === 402) throw new Error("AI credits are exhausted for this workspace");
      // A retired id never recovers; only overload is worth a second attempt.
      if (result.status !== 429 && result.status !== 503) break;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 600));
    }
    if (response) break;
    if (!isWorthAnotherModel(lastStatus)) break;
  }

  if (!response) {
    if (lastStatus === 429) throw new Error("The model is rate limited - try again shortly");
    throw new Error(`The model failed (${lastStatus}) - ${lastDetail.slice(0, 180) || "no detail"}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = payload.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("The model returned nothing");
  return raw.startsWith("{") ? raw : (raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
}
