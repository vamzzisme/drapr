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

const SYSTEM = `You are a fashion archivist cataloguing a single garment photograph.
Return only the requested structured fields. Be specific but brief:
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
      model = "gemini-2.5-flash";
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
            { type: "text", text: "Catalogue this garment." },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "catalogue_garment",
            description: "Record the garment's catalogue fields",
            parameters: {
              type: "object",
              properties: {
                name: { type: "string" },
                brand: { type: ["string", "null"] },
                colour: { type: ["string", "null"] },
                category: { type: "string", enum: [...CATEGORIES] },
                season: { type: "string", enum: [...SEASONS] },
                occasion: { type: "string", enum: [...OCCASIONS] },
                notes: { type: ["string", "null"] },
              },
              required: ["name", "category", "season", "occasion"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "catalogue_garment" } },
    }),
  });

  if (response.status === 429) throw new Error("AI tagging is rate limited — try again in a moment");
  if (response.status === 402) throw new Error("AI credits are exhausted for this workspace");
  if (!response.ok) throw new Error(`AI tagging failed (${response.status})`);

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }> } }>;
  };
  const raw = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!raw) throw new Error("The model did not return any tags");

  const parsed = JSON.parse(raw) as Partial<GarmentTags>;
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
