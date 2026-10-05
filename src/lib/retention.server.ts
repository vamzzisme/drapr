import { closetFiles } from "./account-data.server";
import { getAdmin } from "./db.server";
import { removeObject } from "./storage.server";

/** Retention periods. The privacy policy (/privacy#retention) states these - keep them in step. */
export const FAILED_TRYON_DAYS = 7;
export const UNSAVED_TRYON_DAYS = 30;
export const GUEST_CLOSET_DAYS = 30;
export const ENGINE_REPORT_DAYS = 30;

/** ponytail: one batch per run; a busy day's backlog clears over the following runs. */
const BATCH = 500;

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

async function removeAll(keys: Array<string | null | undefined>) {
  await Promise.all(
    [...new Set(keys)]
      .filter((key): key is string => !!key)
      .map((key) => removeObject(key).catch(() => undefined)),
  );
}

/**
 * Deletes data past its retention period, across every closet:
 * failed try-ons, unsaved try-ons of closets that opted in under Settings
 * (unless a shared look shows them), idle guest closets with everything in
 * them, and old engine-failure reports.
 * Needs the service-role key - without it the database only shows one user's rows.
 */
export async function purgeExpired() {
  if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
    throw new Error("Purging needs SUPABASE_SERVICE_ROLE_KEY on this deploy");
  }
  const admin = getAdmin();

  // Renders a shared look shows are kept while it's shared.
  const { data: heroes } = await admin.from("outfits").select("hero_job_id").not("hero_job_id", "is", null);
  const keep = new Set((heroes ?? []).map((row) => row.hero_job_id));

  // Old unsaved try-ons go only where the owner switched it on (off by default).
  const { data: optedIn } = await admin
    .from("closet_ai_keys")
    .select("closet_id")
    .eq("auto_delete_tryons", true);
  const autoDelete = (optedIn ?? []).map((row) => row.closet_id);

  const [failed, unsaved] = await Promise.all([
    admin
      .from("tryon_jobs")
      .select("id, result_key, thumb_key")
      .eq("status", "failed")
      .lt("created_at", daysAgo(FAILED_TRYON_DAYS))
      .limit(BATCH),
    // ponytail: one IN list of opted-in closets; page it if that list ever gets huge.
    autoDelete.length
      ? admin
          .from("tryon_jobs")
          .select("id, result_key, thumb_key")
          .eq("is_saved", false)
          .in("closet_id", autoDelete)
          .lt("created_at", daysAgo(UNSAVED_TRYON_DAYS))
          .limit(BATCH)
      : { data: [] },
  ]);
  const jobs = [...(failed.data ?? []), ...(unsaved.data ?? [])].filter((job) => !keep.has(job.id));
  if (jobs.length) {
    const { error } = await admin.from("tryon_jobs").delete().in("id", jobs.map((job) => job.id));
    if (error) throw new Error(`Couldn't purge try-ons (${error.message})`);
    await removeAll(jobs.flatMap((job) => [job.result_key, job.thumb_key]));
  }

  const { data: guests } = await admin
    .from("closets")
    .select("id")
    .is("user_id", null)
    .lt("updated_at", daysAgo(GUEST_CLOSET_DAYS))
    .limit(50);
  let guestClosets = 0;
  for (const guest of guests ?? []) {
    // Files first, so a failure leaves the row to retry next run instead of orphaned files.
    const files = await closetFiles(guest.id);
    await removeAll(files);
    const { error } = await admin.from("closets").delete().eq("id", guest.id).is("user_id", null);
    if (!error) guestClosets += 1;
  }

  const { count: engineReports } = await admin
    .from("feedback")
    .delete({ count: "exact" })
    .eq("user_agent", "system:tryon-engine")
    .lt("created_at", daysAgo(ENGINE_REPORT_DAYS));

  return { tryOns: jobs.length, guestClosets, engineReports: engineReports ?? 0 };
}
