/**
 * The daily allowance every account gets: one budget of units shared by
 * drapes, tagging and the stylist, sized so a day holds about 8 drapes.
 * Resets at midnight UTC (5:30 am IST), when Cloudflare's free allowance does.
 * ponytail: one fixed budget for everyone; per-plan budgets come with Pro (see /pricing).
 */
export const DAILY_UNITS = 100;

export const COST = {
  /** One drape on the fast engine. */
  drape: 12,
  /** The finer model, or 4+ pieces (two render passes). */
  specialDrape: 18,
  /** One photo read by the tagger (one piece, or a whole photo of several). */
  tag: 1,
  /** One message to the stylist. */
  stylist: 1,
  /** One piece redrawn whole and laid flat: one fast render with one small image, about half a drape. */
  complete: 6,
} as const;

/** Shown when Cloudflare's 10,000 free neurons for the day are spent across everyone. */
export const FREE_QUOTA_OUT =
  "Drapr's free AI for today is all used up. It comes back at 5:30 am tomorrow, so please check back then.";

export type UsageCounts = { drapes: number; specialDrapes: number; tags: number; stylist: number; completes: number };

export type Allowance = UsageCounts & {
  used: number;
  limit: number;
  /** Drapes still possible today at the normal cost. */
  drapesLeft: number;
  /** The owner isn't capped; the meter still shows what was used. */
  unlimited: boolean;
  /** The shared free quota is spent for today, for everyone. */
  freeQuotaOut: boolean;
};

export function unitsUsed(counts: UsageCounts): number {
  return (
    counts.drapes * COST.drape +
    counts.specialDrapes * COST.specialDrape +
    counts.tags * COST.tag +
    counts.stylist * COST.stylist +
    counts.completes * COST.complete
  );
}

export function allowanceOf(counts: UsageCounts, unlimited = false, freeQuotaOut = false): Allowance {
  const used = unitsUsed(counts);
  return {
    ...counts,
    used,
    limit: DAILY_UNITS,
    drapesLeft: Math.max(0, Math.floor((DAILY_UNITS - used) / COST.drape)),
    unlimited,
    freeQuotaOut,
  };
}

/** Why an action was refused, in words the person can act on. */
export function outOfAllowance(action: keyof typeof COST): string {
  const what =
    action === "drape" || action === "specialDrape"
      ? "drape"
      : action === "tag"
        ? "tag"
        : action === "complete"
          ? "piece completion"
          : "stylist message";
  return `That's today's free allowance used up, so this ${what} has to wait. It resets at 5:30 am.`;
}
