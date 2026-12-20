import { isDress, ruleBreaks, traditionOf } from "./style-rules";
import type { Garment, TryOnJob } from "./wardrobe.server";

const TOP_CATEGORIES = ["tops", "dresses", "outerwear"];

function jobIds(job: TryOnJob): string[] {
  return job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
}

export type SuggestedPair = {
  key: string;
  top: Garment;
  bottom: Garment | null;
};

export type StudioFeed = {
  recent: TryOnJob[];
  untried: Garment[];
  pairs: SuggestedPair[];
};

/**
 * Builds the signed-in studio feed: the latest renders, pieces that have never
 * been draped, and combinations that exist on the rail but were never rendered.
 */
export function buildStudioFeed(garments: Garment[], jobs: TryOnJob[]): StudioFeed {
  const succeeded = jobs.filter((job) => job.status === "succeeded" && job.resultSrc);
  const recent = succeeded.slice(0, 6);

  const draped = new Set<string>();
  const renderedKeys = new Set<string>();
  for (const job of succeeded) {
    const ids = jobIds(job);
    ids.forEach((id) => draped.add(id));
    renderedKeys.add(ids.slice().sort().join("+"));
  }

  const untried = garments
    .filter((garment) => !draped.has(garment.id))
    .sort((a, b) => {
      if (a.is_favourite !== b.is_favourite) return a.is_favourite ? -1 : 1;
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    })
    .slice(0, 10);

  const tops = garments.filter((garment) => TOP_CATEGORIES.includes(garment.category));
  const bottoms = garments.filter((garment) => garment.category === "bottoms");
  const pairs: SuggestedPair[] = [];
  const usedTops = new Set<string>();
  for (const top of tops) {
    if (pairs.length >= 4) break;
    if (usedTops.has(top.id)) continue;
    // A dress covers the legs, so it is suggested on its own.
    // Only bottoms the rules allow, same tradition first (a kurta finds its churidar before jeans).
    const allowed = bottoms
      .filter((bottom) => ruleBreaks([top, bottom]).length === 0)
      .sort((a, b) => Number(traditionOf(b) === traditionOf(top)) - Number(traditionOf(a) === traditionOf(top)));
    if (!isDress(top) && bottoms.length && !allowed.length) continue;
    const candidates = !isDress(top) && allowed.length ? allowed : [null];
    for (const bottom of candidates) {
      const ids = [top.id, bottom?.id].filter((id): id is string => Boolean(id));
      const key = ids.slice().sort().join("+");
      if (renderedKeys.has(key)) continue;
      renderedKeys.add(key);
      usedTops.add(top.id);
      pairs.push({
        key,
        top,
        bottom: bottom ?? null,
      });
      break;
    }
  }

  return { recent, untried, pairs };
}

const EXTRAS = ["outerwear", "footwear", "caps", "eyewear", "bags", "jewellery", "watches", "accessories"];

/** Small seeded generator, so the first roll is the same on server and client (and all day). */
function seeded(seed: number) {
  // Close seeds (n, n+1) start almost equal, so spread the seed and skip a few steps.
  let value = Math.abs(Math.imul(seed + 1, 2654435761)) % 2147483647 || 1;
  const next = () => (value = (value * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) next();
  return next;
}

export const STYLES = ["casual", "formal", "streetwear", "ethnic"] as const;
export type Style = (typeof STYLES)[number];

const ETHNIC = /kurta|kurti|sherwani|saree|sari\b|lehenga|anarkali|dhoti|nehru|bandhgala|salwar|churidar|dupatta|ethnic/i;
const STREET = /graphic|oversized|over sized|hoodie|sweatshirt|cargo|jogger|varsity|university|street|manga|spiderverse/i;
const FORMAL = /blazer|suit|tuxedo|formal|oxford|chinos/i;

/**
 * Which quick-pick styles a piece fits.
 * ponytail: name keywords plus the occasion tag; add "ethnic" and "streetwear"
 * to the garment_occasion enum (and auto-tagging) when the heuristic misses too much.
 */
export function stylesOf(garment: Pick<Garment, "name" | "occasion">): Style[] {
  const name = garment.name ?? "";
  const out: Style[] = [];
  // Ethnic wear is its own pick, so a formal kurta doesn't show up under Formal.
  if (ETHNIC.test(name)) return ["ethnic"];
  if (STREET.test(name) || garment.occasion === "sport") out.push("streetwear");
  if (FORMAL.test(name) || ["formal", "work", "party"].includes(garment.occasion ?? "")) out.push("formal");
  if (!out.includes("formal") && (out.length === 0 || garment.occasion === "casual")) out.push("casual");
  return out;
}

/**
 * Picks a random outfit: a top and bottoms, or a dress on its own (a dress
 * covers both), plus one extra when there is one. With a style, the top or
 * dress comes from that style; bottoms and extras do too when there are any.
 */
export function rollFit(garments: Garment[], seed: number, style?: Style | null): Garment[] {
  const random = seeded(seed);
  const pick = <T>(list: T[]) => (list.length ? list[Math.floor(random() * list.length)] : undefined);
  const inStyle = (list: Garment[]) => {
    if (!style) return list;
    const styled = list.filter((g) => stylesOf(g).includes(style));
    return styled.length ? styled : list;
  };
  const allTops = garments.filter((g) => g.category === "tops");
  const allDresses = garments.filter((g) => g.category === "dresses");
  const styledTops = style ? allTops.filter((g) => stylesOf(g).includes(style)) : allTops;
  const styledDresses = style ? allDresses.filter((g) => stylesOf(g).includes(style)) : allDresses;
  // A style with no top or dress of its own falls back to everything.
  const anyStyled = styledTops.length + styledDresses.length > 0;
  const tops = anyStyled ? styledTops : allTops;
  const dresses = anyStyled ? styledDresses : allDresses;
  const bottoms = inStyle(garments.filter((g) => g.category === "bottoms"));
  const extras = inStyle(garments.filter((g) => EXTRAS.includes(g.category)));
  const useDress = dresses.length > 0 && (tops.length === 0 || random() < dresses.length / (dresses.length + tops.length));
  const fits = (outfit: Garment[], piece: Garment) => ruleBreaks([...outfit, piece]).length === 0;
  const top = useDress ? pick(dresses) : pick(tops);
  const base = [top].filter((g): g is Garment => Boolean(g));
  if (!useDress) {
    const bottom = pick(bottoms.filter((b) => fits(base, b)));
    if (bottom) base.push(bottom);
  }
  const extra = pick(extras.filter((e) => fits(base, e)));
  return extra ? [...base, extra] : base;
}

/* ---------------------- roulette: pick a good fit ---------------------- */

/** Fashion colour words to RGB, longest first so "olive green" beats "green". */
const COLOUR_WORDS: Array<[string, [number, number, number]]> = (
  [
    ["off white", [245, 242, 232]], ["off-white", [245, 242, 232]], ["white", [250, 250, 250]], ["cream", [240, 230, 205]],
    ["ivory", [245, 240, 225]], ["beige", [222, 205, 175]], ["sand", [210, 190, 155]], ["khaki", [190, 175, 130]],
    ["tan", [200, 160, 115]], ["camel", [193, 154, 107]], ["mustard", [205, 160, 40]], ["yellow", [240, 210, 60]],
    ["gold", [200, 160, 60]], ["orange", [235, 130, 40]], ["rust", [183, 65, 14]], ["terracotta", [200, 100, 70]],
    ["brown", [120, 80, 50]], ["chocolate", [90, 55, 35]], ["espresso", [70, 45, 30]], ["coffee", [110, 75, 50]],
    ["maroon", [110, 25, 35]], ["burgundy", [120, 30, 45]], ["wine", [114, 47, 55]], ["red", [200, 40, 40]],
    ["pink", [235, 150, 170]], ["blush", [235, 195, 190]], ["peach", [245, 190, 160]], ["coral", [240, 128, 110]],
    ["lavender", [190, 170, 220]], ["lilac", [200, 165, 210]], ["purple", [110, 60, 140]], ["mauve", [175, 120, 140]],
    ["olive green", [110, 115, 55]], ["olive", [110, 115, 55]], ["sage", [160, 175, 140]], ["mint", [170, 225, 195]],
    ["bottle green", [20, 75, 45]], ["emerald", [20, 130, 85]], ["forest", [35, 80, 45]], ["green", [60, 140, 70]],
    ["teal", [30, 120, 125]], ["turquoise", [60, 200, 195]], ["sky blue", [140, 190, 230]], ["light blue", [165, 200, 230]],
    ["navy", [30, 40, 75]], ["indigo", [55, 50, 110]], ["denim", [80, 105, 140]], ["blue", [50, 95, 185]],
    ["charcoal", [55, 55, 60]], ["grey", [140, 140, 140]], ["gray", [140, 140, 140]], ["silver", [190, 190, 195]],
    ["black", [20, 20, 20]],
  ] as Array<[string, [number, number, number]]>
).sort((a, b) => b[0].length - a[0].length);

/**
 * A piece's name without its colour words, for drape prompts: the engines
 * trust a word over the picture, so "Beige striped shirt" came out brownish
 * when the photo was nearly white. The picture carries the colour. Denim stays
 * (it's a fabric); a name that is only a colour is kept as it is.
 */
export function withoutColours(name: string): string {
  const out = COLOUR_WORDS.filter(([word]) => word !== "denim")
    .reduce((text, [word]) => text.replace(new RegExp(`\\b(?:(?:light|dark|pale|deep|bright)\\s+)?${word}\\b`, "gi"), " "), name)
    // Leftover joiners from "black-and-white", "navy & white", "blue/grey".
    .replace(/(^|\s)(?:[-&/]|-?and-?)+(?=\s|$)/gi, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return out || name;
}

/** RGB of a tagged colour word ("olive green", "White"), or null when unknown. */
export function colourRgb(word: string | null | undefined): [number, number, number] | null {
  const text = (word ?? "").toLowerCase();
  return COLOUR_WORDS.find(([name]) => text.includes(name))?.[1] ?? null;
}

function hexRgb(raw: string): [number, number, number] | null {
  const hex = raw.match(/#([0-9a-f]{6})\b/i)?.[1];
  if (!hex) return colourRgb(raw);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

const distance = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** Hue (0-360) and saturation (0-1) for the clash check; neutrals have low saturation or are very light or dark. */
function hueSat([r, g, b]: [number, number, number]): { hue: number; sat: number; neutral: boolean } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const light = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1));
  let hue = 0;
  if (max !== min) {
    const [rr, gg, bb] = [r / 255, g / 255, b / 255];
    const d = max - min;
    hue = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
    hue = (hue * 60 + 360) % 360;
  }
  // Navy, denim, khaki, beige, brown and the like pair with anything.
  const neutral = sat < 0.35 || light > 0.85 || light < 0.22;
  return { hue, sat, neutral };
}

/** What the roulette knows about the wearer: shades from their colouring read, and past drape scores. */
export type FitContext = {
  flatter: string[];
  avoid: string[];
  ratings: Array<{ ids: string[]; score: number }>;
};

/** Near the face counts most: tops, dresses and outer layers. */
const FACE_WEIGHT: Record<string, number> = { tops: 2, dresses: 2, outerwear: 2, bottoms: 1, footwear: 0.5 };

/**
 * How good a fit is likely to look on this wearer, from code alone (no AI
 * call): shades from their colouring read, colour clashes, and how they
 * rated drapes with the same pieces. Higher is better.
 * ponytail: a heuristic; swap for a model score if it still misses.
 */
export function fitScore(fit: Garment[], ctx: FitContext): number {
  const flatter = ctx.flatter.map(hexRgb).filter((rgb): rgb is [number, number, number] => !!rgb);
  const avoid = ctx.avoid.map(hexRgb).filter((rgb): rgb is [number, number, number] => !!rgb);
  let score = 0;
  const colours: Array<ReturnType<typeof hueSat>> = [];
  for (const piece of fit) {
    const weight = FACE_WEIGHT[piece.category] ?? 0.3;
    const rgb = colourRgb(piece.colour);
    if (piece.is_favourite) score += 0.5;
    if (!rgb) continue;
    if (avoid.some((shade) => distance(shade, rgb) < 70)) score -= 3 * weight;
    if (flatter.some((shade) => distance(shade, rgb) < 70)) score += 1.5 * weight;
    if (weight >= 1) colours.push(hueSat(rgb));
  }
  // Two strong colours far apart on the wheel (blue with orange, red with green) clash.
  const strong = colours.filter((colour) => !colour.neutral);
  for (let i = 0; i < strong.length; i++)
    for (let j = i + 1; j < strong.length; j++) {
      const gap = Math.abs(strong[i]!.hue - strong[j]!.hue);
      if (Math.min(gap, 360 - gap) > 100) score -= 2;
    }
  // Head-to-toe one light colour reads washed out.
  const pale = fit.filter((piece) => (FACE_WEIGHT[piece.category] ?? 0) >= 1 && (colourRgb(piece.colour)?.reduce((a, b) => a + b, 0) ?? 0) > 690);
  if (pale.length >= 2) score -= 2;

  // The wearer's own scores: the same clothes rated before count most.
  const clothes = fit.filter((piece) => (FACE_WEIGHT[piece.category] ?? 0) >= 1).map((piece) => piece.id);
  for (const rating of ctx.ratings) {
    const shared = clothes.filter((id) => rating.ids.includes(id)).length;
    if (shared >= 2 || (shared === 1 && clothes.length === 1)) score += (rating.score - 6) * 1.5;
    else if (shared === 1) score += (rating.score - 6) * 0.2;
  }
  return score;
}

/**
 * Outfit roulette: rolls many outfits that pass the hard rules and shows one
 * of the best few for this wearer, so a spin still surprises but never lands
 * on something their colouring or past scores rule out.
 */
export function pickFit(garments: Garment[], seed: number, style: Style | null | undefined, ctx: FitContext): Garment[] {
  const seen = new Map<string, { fit: Garment[]; score: number }>();
  for (let k = 0; k < 30; k++) {
    const fit = rollFit(garments, seed * 31 + k, style);
    const key = fit.map((piece) => piece.id).sort().join("+");
    if (fit.length && !seen.has(key)) seen.set(key, { fit, score: fitScore(fit, ctx) });
  }
  const best = [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 3);
  return best.length ? best[Math.floor(seeded(seed)() * best.length)]!.fit : [];
}
