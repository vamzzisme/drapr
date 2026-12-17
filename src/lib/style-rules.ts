/**
 * Drapr's fashion rules: one source for the code that builds outfits
 * (studio pairs, shuffle, the stylist report) and the text every styling
 * prompt reads. Edit STYLE_KNOWLEDGE and the rules below together.
 */

export type RulePiece = { name: string; category: string; fit_for?: string | null };

const has = (piece: RulePiece, re: RegExp) => re.test((piece.name ?? "").toLowerCase());

// ponytail: piece types come from the name the tagger writes (it is told to name
// the exact type). Add a `kind` column if names prove too loose.
const KURTA = /kurta|kurti|pathani/;
const SHERWANI = /sherwani|achkan/;
const INDIAN_BOTTOM = /churidar|salwar|patiala|dhoti|pyjama|pajama|lungi|mundu|veshti|lehenga|sharara|gharara|legging/;
const CASUAL_BOTTOM = /jogger|cargo|short|track|sweatpant/;
const TAILORED_BOTTOM = /chino|trouser|slack|formal pant|suit pant/;
const SPORT_BOTTOM = /track|sweatpant/;
const WESTERN_TOP = /t-shirt|tshirt|\btee\b|polo|hoodie|sweatshirt|shirt|blazer/;
const SPORT_SHOE = /sneaker|trainer|running|sports shoe|slide|flip[- ]?flop/;
const CASUAL_SHOE = /slide|flip[- ]?flop/;
const DRESS_SHOE = /oxford|derby|brogue/;
const BLAZER = /blazer|suit jacket|tuxedo/;
// "Dress shirt", "dress pants" and "dress shoes" are not dresses.
const DRESS = /\bdress\b(?!\s*(shirt|pant|trouser|shoe))|gown|jumpsuit|playsuit|romper|saree|\bsari\b|anarkali|lehenga (choli|set)/;
const CLOTHING = ["tops", "bottoms", "dresses", "outerwear"];

/** A one-piece outfit: tagged as a dress, or named as one even when filed under tops. */
export function isDress(piece: RulePiece): boolean {
  return piece.category === "dresses" || (["tops", "outerwear"].includes(piece.category) && has(piece, DRESS));
}

/** The category a piece belongs in: a dress filed under tops or outerwear moves to dresses. */
export function garmentCategory<C extends string>(name: string, category: C): C | "dresses" {
  return isDress({ name, category }) ? "dresses" : category;
}

/** Types inside the mixed categories: earrings and a necklace are both jewellery but go on together. */
const MIXED_TYPES: Array<[string, RegExp]> = [
  ["earrings", /earring|jhumka|stud|hoop/],
  ["necklace", /necklace|chain|pendant|choker|mangalsutra/],
  ["ring", /\brings?\b/],
  ["bracelet", /bracelet|bangle|kada|cuff/],
  ["anklet", /anklet|payal/],
  ["nose pin", /nose/],
  ["belt", /belt/],
  ["scarf", /scarf|stole|dupatta|muffler/],
  ["tie", /\btie\b|bow ?tie/],
  ["socks", /sock/],
];

/**
 * What a piece counts as for "one of each per drape": its category, or for
 * jewellery and accessories the type in its name (a piece of unknown type
 * counts as its own kind).
 */
export function pieceKind(piece: { name: string; category: string }): string {
  if (piece.category !== "jewellery" && piece.category !== "accessories") return garmentCategory(piece.name, piece.category);
  const name = piece.name.toLowerCase();
  return MIXED_TYPES.find(([, test]) => test.test(name))?.[0] ?? `${piece.category}:${name}`;
}

/** "indian" for ethnic pieces, "western" otherwise; accessories have none. */
export function traditionOf(piece: RulePiece): "indian" | "western" | null {
  if (has(piece, /kurta|kurti|pathani|sherwani|achkan|bandhgala|jodhpuri|nehru|anarkali|saree|\bsari\b|lehenga|choli|dupatta|mojari|jutti|kolhapuri/))
    return "indian";
  if (has(piece, INDIAN_BOTTOM) && !has(piece, /legging/)) return "indian";
  if (["tops", "bottoms", "dresses", "outerwear", "footwear"].includes(piece.category)) return "western";
  return null;
}

/**
 * Every rule an outfit breaks, as short lines a person can read. Empty means
 * it passes. Pieces are the outfit's garments, in any order.
 */
export function ruleBreaks(pieces: RulePiece[]): string[] {
  const out: string[] = [];
  const by = (cat: string) => pieces.filter((p) => p.category === cat);
  const dresses = pieces.filter(isDress);
  const tops = [...by("tops"), ...by("outerwear")].filter((p) => !isDress(p));
  const bottoms = by("bottoms");
  const shoes = by("footwear");

  if (bottoms.length > 1) out.push("Two bottoms in one outfit");
  if (shoes.length > 1) out.push("Two pairs of shoes in one outfit");
  const cuts = new Set(pieces.filter((p) => CLOTHING.includes(p.category)).map((p) => p.fit_for));
  if (cuts.has("men") && cuts.has("women")) out.push("Mixes pieces cut for men and for women");

  for (const top of [...tops, ...dresses]) {
    for (const bottom of bottoms) {
      const pair = `${top.name} with ${bottom.name}`;
      if (has(top, KURTA) && has(bottom, CASUAL_BOTTOM)) out.push(`${pair}: a kurta never goes with joggers, cargos, shorts or track pants`);
      else if (has(top, KURTA) && top.fit_for !== "women" && has(bottom, TAILORED_BOTTOM))
        out.push(`${pair}: a kurta goes with churidar, pyjama, dhoti or jeans, never chinos or trousers`);
      if (has(top, SHERWANI) && !has(bottom, INDIAN_BOTTOM)) out.push(`${pair}: a sherwani needs churidar, dhoti or pyjama`);
      if (has(top, BLAZER) && has(bottom, SPORT_BOTTOM)) out.push(`${pair}: tailoring and track pants fight`);
      if (has(bottom, /churidar|salwar|patiala/) && has(top, WESTERN_TOP) && !has(top, KURTA))
        out.push(`${pair}: churidar and salwar are worn under a kurta, not a western top`);
    }
  }

  // A dress (anarkali, saree, gown, jumpsuit...) drapes top to bottom on its own:
  // only shoes and accessories go with it.
  for (const dress of dresses) {
    if (pieces.some((p) => p !== dress && CLOTHING.includes(p.category)))
      out.push(`${dress.name} is worn on its own: no top, outer layer or bottoms with it`);
  }

  for (const shoe of shoes) {
    if ([...tops, ...dresses].some((t) => has(t, SHERWANI)) && has(shoe, SPORT_SHOE))
      out.push(`${shoe.name} with a sherwani: wear mojaris or formal shoes`);
    if (tops.some((t) => has(t, BLAZER)) && has(shoe, CASUAL_SHOE)) out.push(`${shoe.name} with a blazer: too casual`);
    if (has(shoe, DRESS_SHOE) && bottoms.some((b) => has(b, CASUAL_BOTTOM)))
      out.push(`${shoe.name} with ${bottoms[0]!.name}: dress shoes need tailored bottoms`);
  }
  return [...new Set(out)];
}

/** One wardrobe piece as a prompt line, with the facts the rules and stylist need. */
export function pieceLine(g: RulePiece & {
  colour?: string | null;
  brand?: string | null;
  season?: string | null;
  occasion?: string | null;
  is_favourite?: boolean | null;
}): string {
  const tradition = traditionOf(g);
  return [
    g.name,
    g.colour,
    g.brand,
    g.category,
    tradition === "indian" ? "indian wear" : null,
    g.fit_for && g.fit_for !== "unisex" ? `cut for ${g.fit_for}` : null,
    g.season,
    g.occasion,
    g.is_favourite ? "favourite" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What the wardrobe has per category, so buys fill real gaps. */
export function wardrobeGaps(pieces: RulePiece[]): string {
  const counts = new Map<string, number>();
  for (const p of pieces) {
    const key = traditionOf(p) === "indian" ? `${p.category} (indian)` : p.category;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const all = ["tops", "bottoms", "dresses", "outerwear", "footwear", "bags", "watches", "jewellery", "eyewear"];
  const missing = all.filter((c) => !counts.has(c));
  return [
    `Wardrobe counts: ${[...counts].map(([k, n]) => `${k} ${n}`).join(", ") || "empty"}.`,
    missing.length ? `Nothing yet in: ${missing.join(", ")}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The stylist's fixed knowledge, written by Drapr and read by every styling
 * prompt (it is part of STYLIST_CRAFT). Plain rules, no hedging.
 */
export const STYLE_KNOWLEDGE = `Hard rules - an outfit that breaks one is wrong, never suggest it:
- A kurta goes with churidar, pyjama, dhoti, salwar or straight jeans. Never chinos, formal trousers, joggers, cargos, shorts or track pants with a kurta. (A women's kurti may also take straight pants, palazzos or leggings.)
- A sherwani or achkan goes only with churidar, dhoti or pyjama, and mojaris or formal shoes - never sneakers or slides.
- A dress, anarkali, saree, gown or jumpsuit is the whole outfit and is draped top to bottom on its own: never add a top, outer layer or bottoms. Only shoes and accessories go with it.
- Churidar and salwar are worn under a kurta, never under a T-shirt, polo, hoodie or shirt.
- One bottom and one pair of shoes per outfit.
- Tailoring (blazer, suit jacket) never with track pants or sweatpants; never slides or flip-flops with a blazer. Oxfords, derbies and brogues need tailored bottoms, not joggers, cargos or shorts.
- Match formality across the outfit: festive Indian wear (silk, brocade, zari, sherwani) is for weddings and festivals; a cotton kurta is daywear.
- Dress the client as they dress (menswear, womenswear or both, as given). Never put a piece cut for the other side in their outfit unless they dress as "any".

Indian and fusion wear:
- Kurta length sets the bottom: long kurtas (knee and below) with churidar or slim pyjama; short kurtas also work with straight dark jeans.
- A Nehru jacket or bandhgala layers over a kurta, or over a shirt with trousers - both are right.
- Footwear for Indian wear: mojaris, juttis, kolhapuris or clean loafers; plain white sneakers only with a casual cotton kurta and jeans.
- Colour: Indian wear carries saturated jewel tones, mustard, maroon, bottle green and ivory well; judge each against the client's undertone like any other colour.`;
