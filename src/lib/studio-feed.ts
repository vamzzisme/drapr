import type { Garment, TryOnJob } from "./wardrobe.server";

const TOP_CATEGORIES = ["tops", "dresses", "outerwear"];

function jobIds(job: TryOnJob): string[] {
  return job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
}

export type SuggestedPair = {
  key: string;
  top: Garment;
  bottom: Garment | null;
  extra: Garment | null;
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
  const extras = garments.filter(
    (garment) => !TOP_CATEGORIES.includes(garment.category) && garment.category !== "bottoms",
  );

  const pairs: SuggestedPair[] = [];
  const usedTops = new Set<string>();
  for (const top of tops) {
    if (pairs.length >= 4) break;
    if (usedTops.has(top.id)) continue;
    const candidates = bottoms.length ? bottoms : [null];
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
        extra: extras[pairs.length % Math.max(extras.length, 1)] ?? null,
      });
      break;
    }
  }

  return { recent, untried, pairs };
}
