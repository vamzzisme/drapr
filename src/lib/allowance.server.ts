import { allowanceOf, COST, FREE_QUOTA_OUT, outOfAllowance, type Allowance } from "./allowance";
import { ownerSql } from "./db.server";

/*
 * Today's use for one closet, read straight from what happened: drapes from
 * tryon_jobs (failed ones are free), stylist messages from stylist_messages,
 * and tagging from ai_usage (tagging leaves no other trace).
 * "Today" is the UTC day, which is when Cloudflare's allowance resets.
 */
export async function allowanceFor(closetId: string): Promise<Allowance> {
  const sql = ownerSql();
  const [rows, admin, quotaOut] = await Promise.all([
    sql`select
      (select count(*) from public.tryon_jobs where closet_id = ${closetId} and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
         and status <> 'failed' and not (coalesce(engine_detail, '') like '%klein-9b%' or coalesce(array_length(garment_ids, 1), 0) > 3)) as drapes,
      (select count(*) from public.tryon_jobs where closet_id = ${closetId} and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
         and status <> 'failed' and (coalesce(engine_detail, '') like '%klein-9b%' or coalesce(array_length(garment_ids, 1), 0) > 3)) as special,
      (select count(*) from public.stylist_messages where closet_id = ${closetId} and role = 'user' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as stylist,
      (select count(*) from public.ai_usage where closet_id = ${closetId} and kind = 'tag' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as tags,
      (select count(*) from public.ai_usage where closet_id = ${closetId} and kind = 'complete' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as completes`,
    sql`select 1 from public.closets c join public.user_roles r on r.user_id = c.user_id
        where c.id = ${closetId} and r.role = 'admin' limit 1`,
    freeQuotaOut(),
  ]);
  const row = rows[0] ?? {};
  return allowanceOf(
    {
      drapes: Number(row["drapes"] ?? 0),
      specialDrapes: Number(row["special"] ?? 0),
      tags: Number(row["tags"] ?? 0),
      stylist: Number(row["stylist"] ?? 0),
      completes: Number(row["completes"] ?? 0),
    },
    admin.length > 0,
    quotaOut,
  );
}

/** Actions that render on Cloudflare Workers AI and so spend the shared free neurons. */
const CLOUDFLARE_ACTIONS = new Set<keyof typeof COST>(["drape", "specialDrape", "complete"]);
/** Stops a little short of Cloudflare's 10,000 free neurons a day, so drapes already running don't tip it over. */
const NEURON_STOP = 9_600;
let quotaCache: { at: number; out: boolean } | null = null;

/**
 * Whether today's shared free quota is spent, from Cloudflare's own usage
 * numbers (cached a minute per server). Unknown counts as not spent:
 * Cloudflare's own refusal is still caught where it renders.
 */
export async function freeQuotaOut(): Promise<boolean> {
  if (quotaCache && Date.now() - quotaCache.at < 60_000) return quotaCache.out;
  const { cloudflareUsage } = await import("./admin.server");
  const usage = await cloudflareUsage();
  quotaCache = { at: Date.now(), out: usage.ok && usage.neuronsToday >= NEURON_STOP };
  return quotaCache.out;
}

/** Cloudflare refused for quota: remember it so the next requests stop early. */
export function markFreeQuotaOut(): void {
  quotaCache = { at: Date.now(), out: true };
}

/** Throws a friendly error when this action would go past today's allowance. */
export async function assertAllowance(closetId: string, action: keyof typeof COST): Promise<void> {
  // A signed-out closet is free to make (clear the cookie, get another), so it
  // must not come with its own allowance; the landing-page demo has its own limit.
  const [closet] = await ownerSql()`select user_id from public.closets where id = ${closetId}`;
  if (!closet?.["user_id"]) throw new Error("Sign in to use Drapr's AI.");
  if (CLOUDFLARE_ACTIONS.has(action) && (await freeQuotaOut())) throw new Error(FREE_QUOTA_OUT);
  const allowance = await allowanceFor(closetId);
  if (allowance.unlimited) return;
  if (allowance.used + COST[action] > allowance.limit) throw new Error(outOfAllowance(action));
}

/** Checks the allowance, then records one tagging call. */
export async function spendTag(closetId: string): Promise<void> {
  await assertAllowance(closetId, "tag");
  await ownerSql()`insert into public.ai_usage (closet_id, kind) values (${closetId}, 'tag')`;
}
