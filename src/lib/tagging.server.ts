import { garmentCategory } from "./style-rules";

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
  /** Who the piece is cut for, so Try on can skip pieces that won't suit the wearer. */
  fitFor: (typeof FIT_FOR)[number];
  notes: string | null;
};

export const FIT_FOR = ["men", "women", "unisex"] as const;

const OUTFIT_SYSTEM = `You are a fashion archivist cataloguing every separate clothing item in one photograph: worn by a person, laid out flat, folded or hung.
Reply with a single JSON object and nothing else - no prose, no code fences.
Shape: {"pieces":[{"name":string,"brand":string|null,"colour":string|null,"category":string,"season":string,"occasion":string,"fit_for":string,"notes":string|null,"box_2d":[ymin,xmin,ymax,xmax]}]}
List EVERY distinct garment and accessory you can see, not just the top: tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery and watches. A worn look usually has two to six; a flat lay or pile can hold ten or more, and each one is its own item even when several look alike.
Ignore background fabric that is not a garment (bedsheets, cushions, curtains).
If a person wears a one-piece dress or jumpsuit, record it as a dress and do not invent a separate top and bottom.
- category must be one of: ${CATEGORIES.join(", ")}
- category: any one-piece that covers top to bottom - dress, gown, jumpsuit, playsuit, anarkali, saree, lehenga set - is always "dresses", never tops.
- season must be one of: ${SEASONS.join(", ")}
- occasion must be one of: ${OCCASIONS.join(", ")}
- fit_for: "men" or "women" when the cut, sizing or styling is clearly made for one; otherwise "unisex"
- name: 2-5 words each, e.g. "High-waisted straight jeans". Always include the exact garment type word (kurta, kurti, sherwani, churidar, salwar, saree, chinos, jeans, trousers, joggers, shirt, T-shirt, blazer, sneakers, loafers, mojaris...).
- colour: one or two plain colour words.
- notes: one short styling line, under 100 characters, or null.
- box_2d: the tightest box around that piece only, as integers 0-1000 normalised to the image height (y) and width (x).
Order the list top to bottom: outerwear, tops, dresses, bottoms, footwear, then accessories; for a flat lay, left to right within each.`;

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
    category: garmentCategory(text(parsed.name) ?? "", pick(CATEGORIES, parsed.category, "tops")),
    season: pick(SEASONS, parsed.season, "all_season"),
    occasion: pick(OCCASIONS, parsed.occasion, "casual"),
    fitFor: pick(FIT_FOR, (parsed as { fit_for?: unknown }).fit_for, "unisex"),
    notes: text(parsed.notes),
  };
}

/** The most pieces one photo can add at once (also the batch save limit). */
export const MAX_PIECES = 12;

/** [ymin, xmin, ymax, xmax], each 0-1000 of the image height/width. */
export type PieceBox = [number, number, number, number];
export type OutfitPiece = GarmentTags & { box: PieceBox | null };

function toBox(value: unknown): PieceBox | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [y0, x0, y1, x1] = value.map((n) => Math.min(1000, Math.max(0, Math.round(Number(n)))));
  if ([y0, x0, y1, x1].some((n) => Number.isNaN(n)) || y1! - y0! < 10 || x1! - x0! < 10) return null;
  return [y0!, x0!, y1!, x1!];
}

/**
 * Reads a full-look reference photo and returns every separate piece in it,
 * so a single upload can become a top, a bottom and a few accessories.
 */
export async function autoTagOutfit(imageDataUrl: string): Promise<OutfitPiece[]> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo first");

  const { chatJson, resolveChatTarget } = await import("./ai-chat.server");
  // The lite model first: the full one thinks for 100 s+ over a photo of 9 pieces,
  // past the 20 s call limit, so every outfit fell through to the weaker fallback.
  const target = await resolveChatTarget("fast");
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

  const parsed = JSON.parse(raw) as { pieces?: Array<Partial<GarmentTags> & { box_2d?: unknown }> };
  const pieces = Array.isArray(parsed.pieces) ? parsed.pieces.slice(0, MAX_PIECES) : [];
  if (pieces.length === 0) throw new Error("No pieces could be read from that photo");
  return pieces.map((piece) => ({ ...normalise(piece), box: toBox(piece.box_2d) }));
}

const SYSTEM = `You are a fashion archivist cataloguing a single garment photograph.
Reply with a single JSON object and nothing else - no prose, no code fences.
Shape: {"name":string,"brand":string|null,"colour":string|null,"category":string,"season":string,"occasion":string,"fit_for":string,"notes":string|null}
- category must be one of: ${CATEGORIES.join(", ")}
- category: any one-piece that covers top to bottom - dress, gown, jumpsuit, playsuit, anarkali, saree, lehenga set - is always "dresses", never tops.
- season must be one of: ${SEASONS.join(", ")}
- occasion must be one of: ${OCCASIONS.join(", ")}
- fit_for: "men" or "women" when the cut, sizing or styling is clearly made for one; otherwise "unisex"
Be specific but brief:
- name: 2-5 words, e.g. "Oversized wool blazer". No brand unless it is clearly printed. Always include the exact garment type word (kurta, kurti, sherwani, churidar, salwar, saree, chinos, jeans, trousers, joggers, shirt, T-shirt, blazer, sneakers, loafers, mojaris...).
- colour: one or two plain colour words, e.g. "charcoal", "off-white".
- notes: one short styling line, under 100 characters.
If a field cannot be read from the photo, use null.`;

/**
 * Reads a garment photo and proposes catalogue fields.
 *
 * Shares chatJson with the outfit tagger so both inherit its model fallback:
 * Google retires ids and overloads the free tier in bursts, and a photo that is
 * already uploaded should never be lost to either.
 */
export async function autoTagGarment(imageDataUrl: string): Promise<GarmentTags> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo first");

  const { chatJson, resolveChatTarget } = await import("./ai-chat.server");
  // The lite model reads a single garment as well and answers in a couple of seconds.
  const target = await resolveChatTarget("fast");
  const json = await chatJson(target, [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: [
        { type: "text", text: "Catalogue this garment. Reply with the JSON object only." },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ]);

  const parsed = JSON.parse(json) as Partial<GarmentTags>;
  const pick = <T extends readonly string[]>(list: T, value: unknown, fallback: T[number]) =>
    (typeof value === "string" && (list as readonly string[]).includes(value)
      ? value
      : fallback) as T[number];

  return {
    name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Untitled piece",
    brand: typeof parsed.brand === "string" && parsed.brand.trim() ? parsed.brand.trim() : null,
    colour: typeof parsed.colour === "string" && parsed.colour.trim() ? parsed.colour.trim() : null,
    category: garmentCategory(typeof parsed.name === "string" ? parsed.name : "", pick(CATEGORIES, parsed.category, "tops")),
    season: pick(SEASONS, parsed.season, "all_season"),
    occasion: pick(OCCASIONS, parsed.occasion, "casual"),
    fitFor: pick(FIT_FOR, (parsed as { fit_for?: unknown }).fit_for, "unisex"),
    notes: typeof parsed.notes === "string" && parsed.notes.trim() ? parsed.notes.trim() : null,
  };
}
