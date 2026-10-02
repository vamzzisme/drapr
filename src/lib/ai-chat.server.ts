/**
 * Picks a chat-capable endpoint for text/vision calls.
 *
 * Primary: the Lovable AI gateway (available on Lovable hosting).
 * Fallback: the closet's own Gemini or OpenAI key from Settings, which keeps
 * these features alive on self-hosted deploys.
 */
export type ChatTarget = {
  endpoint: string;
  apiKey: string;
  models: string[];
  /** Next credentials to try if this key is rejected (revoked, deleted, mistyped). */
  fallbacks?: ChatTarget[];
};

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

  const gemini = {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    models: tier === "fast" ? GEMINI_FAST_MODELS : GEMINI_CHAT_MODELS,
  };
  const openai = { endpoint: "https://api.openai.com/v1/chat/completions", models: ["gpt-4o-mini"] };

  // The visitor's own keys come first, then the server's, then shared Lovable credits.
  const candidates: ChatTarget[] = [
    { ...gemini, apiKey: data?.gemini_key ?? "" },
    { ...gemini, apiKey: process.env["GEMINI_API_KEY"] ?? "" },
    { ...openai, apiKey: data?.openai_key ?? "" },
    { ...openai, apiKey: process.env["OPENAI_API_KEY"] ?? "" },
    {
      endpoint: "https://ai.gateway.lovable.dev/v1/chat/completions",
      apiKey: process.env["LOVABLE_API_KEY"] ?? "",
      models: ["google/gemini-2.5-flash", "google/gemini-3.5-flash"],
    },
  ]
    .map((target) => ({ ...target, apiKey: target.apiKey.trim() }))
    .filter((target, index, all) => target.apiKey && all.findIndex((t) => t.apiKey === target.apiKey) === index);

  const [first, ...fallbacks] = candidates;
  if (!first) throw new Error("This needs a key - add your Gemini or OpenAI key in Settings");
  return { ...first, fallbacks };
}

/** Google answers a bad key with 400 "API key"/"Auth key", a revoked one with 401/403. */
function isRejectedKey(status: number, detail: string): boolean {
  return status === 401 || status === 403 || (status === 400 && /api key|auth key/i.test(detail));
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
    if (isRejectedKey(lastStatus, lastDetail)) {
      const [next, ...rest] = target.fallbacks ?? [];
      if (next) return chatJson({ ...next, fallbacks: rest }, messages);
      throw new Error("The AI key was rejected - check the Gemini key in Settings or on the server");
    }
    if (lastStatus === 429) throw new Error("The model is rate limited - try again shortly");
    throw new Error(`The model failed (${lastStatus}) - ${lastDetail.slice(0, 180) || "no detail"}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = payload.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("The model returned nothing");
  return raw.startsWith("{") ? raw : (raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
}
