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
