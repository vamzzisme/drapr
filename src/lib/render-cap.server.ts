import { ownerSql } from "./db.server";

/**
 * Daily try-on cap, so one busy account can't use up the free Cloudflare
 * allowance for everyone. The free renders a day are shared by the people
 * actually rendering; the cap per account shrinks as more of them do.
 * ponytail: paid renders beyond the cap come later; this only says no for now.
 */

/** Cloudflare Workers AI's free daily allowance. */
const FREE_NEURONS = 10_000;
/** One Drapr Free render (FLUX.2 klein 4B), measured on production. */
const NEURONS_PER_RENDER = 130;
/** Kept back for tagging and the stylist, which share the same allowance. */
const RESERVE = 0.15;
const MIN_PER_ACCOUNT = 3;
const MAX_PER_ACCOUNT = 15;

/** Free renders per account today, given how many accounts render. */
export function dailyCap(activeClosets: number): number {
  const shared = Math.floor((FREE_NEURONS * (1 - RESERVE)) / NEURONS_PER_RENDER);
  const perAccount = Math.floor(shared / Math.max(1, activeClosets));
  return Math.min(MAX_PER_ACCOUNT, Math.max(MIN_PER_ACCOUNT, perAccount));
}

/** ponytail: per-instance cache; the active count only needs to be roughly current. */
let activeCache: { value: number; at: number } | null = null;

async function activeClosets(): Promise<number> {
  if (activeCache && Date.now() - activeCache.at < 10 * 60_000) return activeCache.value;
  const rows = await ownerSql()`
    select count(distinct closet_id) as n from public.tryon_jobs
    where created_at > now() - interval '7 days'`;
  const value = Number(rows[0]?.["n"] ?? 1);
  activeCache = { value, at: Date.now() };
  return value;
}

/** Throws a friendly error when this closet has used today's free try-ons. */
export async function assertUnderDailyCap(closetId: string): Promise<void> {
  const sql = ownerSql();
  const [used, admin] = await Promise.all([
    // Today in UTC, which is when Cloudflare's allowance resets (05:30 IST).
    sql`select count(*) as n from public.tryon_jobs
        where closet_id = ${closetId} and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`,
    sql`select 1 from public.closets c join public.user_roles r on r.user_id = c.user_id
        where c.id = ${closetId} and r.role = 'admin' limit 1`,
  ]);
  if (admin.length) return;
  const cap = dailyCap(await activeClosets());
  if (Number(used[0]?.["n"] ?? 0) >= cap) {
    throw new Error(`That's your ${cap} free try-ons for today. More at 5:30 am.`);
  }
}
