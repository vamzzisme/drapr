import { ownerSql } from "./db.server";
import { removeObject } from "./storage.server";

/** Retention periods. The privacy policy (/privacy#retention) states these - keep them in step. */
export const FAILED_TRYON_DAYS = 7;
export const UNSAVED_TRYON_DAYS = 30;
export const GUEST_CLOSET_DAYS = 30;
export const ENGINE_REPORT_DAYS = 30;

/** ponytail: one batch per run; a busy day's backlog clears over the following runs. */
const BATCH = 500;

async function removeAll(keys: Array<string | null | undefined>) {
  await Promise.all(
    [...new Set(keys)]
      .filter((key): key is string => !!key)
      .map((key) => removeObject(key).catch(() => undefined)),
  );
}

type Keys = { k1: string | null; k2: string | null; k3?: string | null };

/**
 * Deletes data past its retention period, across every closet:
 * failed try-ons, unsaved try-ons of closets that opted in under Settings
 * (unless a shared look shows them), idle guest closets with everything in
 * them, and old engine-failure reports. Runs as the database owner (daily cron).
 */
export async function purgeExpired() {
  const sql = ownerSql();

  // Failed try-ons, and unsaved ones where the owner switched clean-up on
  // (off by default). Renders a shared look shows are kept while it's shared.
  const jobs = (await sql`
    delete from public.tryon_jobs j
    where j.id in (
      select j2.id from public.tryon_jobs j2
      where not exists (select 1 from public.outfits o where o.hero_job_id = j2.id)
        and (
          (j2.status = 'failed' and j2.created_at < now() - make_interval(days => ${FAILED_TRYON_DAYS}))
          or (j2.is_saved = false
              and j2.created_at < now() - make_interval(days => ${UNSAVED_TRYON_DAYS})
              and exists (select 1 from public.closet_ai_keys k
                          where k.closet_id = j2.closet_id and k.auto_delete_tryons))
        )
      limit ${BATCH}
    )
    returning j.result_key as k1, j.thumb_key as k2, j.detail_key as k3`) as Keys[];
  await removeAll(jobs.flatMap((job) => [job.k1, job.k2, job.k3]));

  // Idle guest closets with everything in them. Files go first, so a failure
  // leaves the row to retry next run instead of orphaned files.
  const guestIds = (
    (await sql`
      select id from public.closets
      where user_id is null and updated_at < now() - make_interval(days => ${GUEST_CLOSET_DAYS})
      order by updated_at
      limit ${BATCH}`) as Array<{ id: string }>
  ).map((row) => row.id);
  let guestClosets = 0;
  if (guestIds.length) {
    const files = (await sql`
      select image_key as k1, thumb_key as k2 from public.garments where closet_id = any(${guestIds})
      union all select image_key, thumb_key from public.body_photos where closet_id = any(${guestIds})
      union all select result_key, thumb_key from public.tryon_jobs where closet_id = any(${guestIds})
      union all select detail_key, null from public.tryon_jobs where closet_id = any(${guestIds})
      union all select image_key, null from public.stylist_messages where closet_id = any(${guestIds})
      union all select image_key, null from public.outfit_ratings where closet_id = any(${guestIds})`) as Keys[];
    await removeAll(files.flatMap((row) => [row.k1, row.k2]));
    const deleted = await sql`
      delete from public.closets where id = any(${guestIds}) and user_id is null returning id`;
    guestClosets = deleted.length;
  }

  const reports = await sql`
    delete from public.feedback
    where user_agent = 'system:tryon-engine'
      and created_at < now() - make_interval(days => ${ENGINE_REPORT_DAYS})
    returning id`;

  return { tryOns: jobs.length, guestClosets, engineReports: reports.length };
}
