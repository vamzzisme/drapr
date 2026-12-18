import { allowanceOf, COST, outOfAllowance, type Allowance } from "./allowance";
import { ownerSql } from "./db.server";

/*
 * Today's use for one closet, read straight from what happened: drapes from
 * tryon_jobs (failed ones are free), stylist messages from stylist_messages,
 * and tagging from ai_usage (tagging leaves no other trace).
 * "Today" is the UTC day, which is when Cloudflare's allowance resets.
 */
export async function allowanceFor(closetId: string): Promise<Allowance> {
  const sql = ownerSql();
  const [rows, admin] = await Promise.all([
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
  );
}

/** Throws a friendly error when this action would go past today's allowance. */
export async function assertAllowance(closetId: string, action: keyof typeof COST): Promise<void> {
  const allowance = await allowanceFor(closetId);
  if (allowance.unlimited) return;
  if (allowance.used + COST[action] > allowance.limit) throw new Error(outOfAllowance(action));
}

/** Checks the allowance, then records one tagging call. */
export async function spendTag(closetId: string): Promise<void> {
  await assertAllowance(closetId, "tag");
  await ownerSql()`insert into public.ai_usage (closet_id, kind) values (${closetId}, 'tag')`;
}
