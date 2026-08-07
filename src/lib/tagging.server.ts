const CATEGORIES = [
  "tops","bottoms","dresses","outerwear","footwear","caps","eyewear","bags","jewellery","watches","accessories",
] as const;
const SEASONS = ["spring", "summer", "autumn", "winter", "all_season"] as const;
const OCCASIONS = ["casual", "work", "formal", "party", "sport", "travel", "loungewear"] as const;

export type GarmentTags = {
  name: string;
  brand: string | null;
  colour: string | null;
  category: (typeof CATEGORIES)[number];
  season: (typeof SEASONS)[number];
  occasion: (typeof OCCASIONS)[number];
  notes: string | null;
};

const OUTFIT_SYSTEM = `You are a fashion archivist cataloguing every separate item worn in one photograph.
Reply with a single JSON object and nothing else — no prose, no code fences.
Shape: {"pieces":[{"name":string,"brand":string|null,"colour":string|null,"category":string,"season":string,"occasion":string,"notes":string|null}]}
List EVERY distinct garment and accessory you can see, not just the top: tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery and watches. Two to six items is typical for a full look.
If the person wears a one-piece dress or jumpsuit, record it as a dress and do not invent a separate top and bottom.
- category must be one of: ${CATEGORIES.join(", ")}
- season must be one of: ${SEASONS.join(", ")}
- occasion must be one of: ${OCCASIONS.join(", ")}
- name: 2-5 words each, e.g. "High-waisted straight jeans".
- colour: one or two plain colour words.
- notes: one short styling line, under 100 characters, or null.
Order the list top to bottom: outerwear, tops, dresses, bottoms, footwear, then accessories.`;

function normalise(parsed: Partial<GarmentTags>): GarmentTags {
  const pick = <T extends readonly string[]>(list: T, value: unknown, fallback: T[number]) =>
    (typeof value === "string" && (list as readonly string[]).includes(value)
      ? value
      : fallback) as T[number];
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : null;

  return {
    name: text(parsed.name) ?? "Untitled piece",
    brand: text(parsed.brand),
    colour: text(parsed.colour),
    category: pick(CATEGORIES, parsed.category, "tops"),
    season: pick(SEASONS, parsed.season, "all_season"),
    occasion: pick(OCCASIONS, parsed.occasion, "casual"),
    notes: text(parsed.notes),
  };
}

/**
 * Reads a full-look reference photo and returns every separate piece in it,
 * so a single upload can become a top, a bottom and a few accessories.
 */
export async function autoTagOutfit(imageDataUrl: string): Promise<GarmentTags[]> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo first");

  const { chatJson, resolveChatTarget } = await import("./ai-chat.server");
  const target = await resolveChatTarget();
  const raw = await chatJson(target, [
    { role: "system", content: OUTFIT_SYSTEM },
    {
      role: "user",
      content: [
        { type: "text", text: "Catalogue every piece worn here. Reply with the JSON object only." },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ]);

  const parsed = JSON.parse(raw) as { pieces?: Array<Partial<GarmentTags>> };
  const pieces = Array.isArray(parsed.pieces) ? parsed.pieces.slice(0, 8) : [];
  if (pieces.length === 0) throw new Error("No pieces could be read from that photo");
  return pieces.map(normalise);
}

const SYSTEM = `You are a fashion archivist cataloguing a single garment photograph.
Reply with a single JSON object and nothing else — no prose, no code fences.
Shape: {"name":string,"brand":string|null,"colour":string|null,"category":string,"season":string,"occasion":string,"notes":string|null}
- category must be one of: ${CATEGORIES.join(", ")}
- season must be one of: ${SEASONS.join(", ")}
- occasion must be one of: ${OCCASIONS.join(", ")}
Be specific but brief:
- name: 2-5 words, e.g. "Oversized wool blazer". No brand unless it is clearly printed.
- colour: one or two plain colour words, e.g. "charcoal", "off-white".
- notes: one short styling line, under 100 characters.
If a field cannot be read from the photo, use null.`;

/**
 * Reads a garment photo and proposes catalogue fields.
 *
 * Primary: the Lovable AI gateway (available on Lovable hosting).
 * Fallback: the closet's own OpenAI key from Settings — this is what keeps
 * auto-tagging working on self-hosted deploys such as Vercel.
 */
export async function autoTagGarment(imageDataUrl: string): Promise<GarmentTags> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo first");

  const lovableKey = process.env["LOVABLE_API_KEY"];
  let endpoint = "https://ai.gateway.lovable.dev/v1/chat/completions";
  let apiKey = lovableKey;
  let model = "google/gemini-2.5-flash";

  if (!apiKey) {
    const { requireClosetId } = await import("./closet.server");
    const { getAdmin } = await import("./db.server");
    const closetId = await requireClosetId();
    const { data } = await getAdmin()
      .from("closet_ai_keys")
      .select("openai_key, gemini_key")
      .eq("closet_id", closetId)
      .maybeSingle();
    const geminiKey = data?.gemini_key ?? process.env["GEMINI_API_KEY"] ?? null;
    const openaiKey = data?.openai_key ?? process.env["OPENAI_API_KEY"] ?? null;

    if (geminiKey) {
      // Google's OpenAI-compatible endpoint keeps the same request/response shape.
      endpoint = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
      apiKey = geminiKey;
      // "…-latest" tracks Google's current Flash release; pinned 2.5 ids are
      // now 404 for new API keys.
      model = "gemini-flash-latest";
    } else if (openaiKey) {
      endpoint = "https://api.openai.com/v1/chat/completions";
      apiKey = openaiKey;
      model = "gpt-4o-mini";
    } else {
      throw new Error("AI tagging needs a key — add your Gemini or OpenAI key in Settings");
    }
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: [
            { type: "text", text: "Catalogue this garment. Reply with the JSON object only." },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (response.status === 429) throw new Error("AI tagging is rate limited — try again in a moment");
  if (response.status === 402) throw new Error("AI credits are exhausted for this workspace");
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("auto-tag failed", response.status, detail.slice(0, 500));
    throw new Error(`AI tagging failed (${response.status}) — ${detail.slice(0, 180) || "no detail"}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = payload.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("The model did not return any tags");

  const json = raw.startsWith("{") ? raw : (raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
  const parsed = JSON.parse(json) as Partial<GarmentTags>;
  const pick = <T extends readonly string[]>(list: T, value: unknown, fallback: T[number]) =>
    (typeof value === "string" && (list as readonly string[]).includes(value)
      ? value
      : fallback) as T[number];

  return {
    name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Untitled piece",
    brand: typeof parsed.brand === "string" && parsed.brand.trim() ? parsed.brand.trim() : null,
    colour: typeof parsed.colour === "string" && parsed.colour.trim() ? parsed.colour.trim() : null,
    category: pick(CATEGORIES, parsed.category, "tops"),
    season: pick(SEASONS, parsed.season, "all_season"),
    occasion: pick(OCCASIONS, parsed.occasion, "casual"),
    notes: typeof parsed.notes === "string" && parsed.notes.trim() ? parsed.notes.trim() : null,
  };
}
