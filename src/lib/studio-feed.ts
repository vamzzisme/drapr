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
    const candidates = top.category !== "dresses" && bottoms.length ? bottoms : [null];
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

/**
 * Picks a random outfit: a top and bottoms, or a dress on its own (a dress
 * covers both), plus one extra when there is one.
 */
export function rollFit(garments: Garment[], seed: number): Garment[] {
  const random = seeded(seed);
  const pick = <T>(list: T[]) => (list.length ? list[Math.floor(random() * list.length)] : undefined);
  const tops = garments.filter((g) => g.category === "tops");
  const bottoms = garments.filter((g) => g.category === "bottoms");
  const dresses = garments.filter((g) => g.category === "dresses");
  const extras = garments.filter((g) => EXTRAS.includes(g.category));
  const useDress = dresses.length > 0 && (tops.length === 0 || random() < dresses.length / (dresses.length + tops.length));
  const base = useDress ? [pick(dresses)] : [pick(tops), pick(bottoms)];
  return [...base, pick(extras)].filter((g): g is Garment => Boolean(g));
}
