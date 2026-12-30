import { requireViewer } from "./auth.server";
import { getAdmin, ownerSql } from "./db.server";

/** True when the signed-in viewer holds the `admin` role. */
export async function viewerIsAdmin(): Promise<boolean> {
  const { getViewer } = await import("./auth.server");
  const viewer = await getViewer().catch(() => null);
  if (!viewer) return false;
  const { data, error } = await getAdmin()
    .from("user_roles")
    .select("role")
    .eq("user_id", viewer.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

async function requireAdmin() {
  const viewer = await requireViewer();
  const { data, error } = await getAdmin()
    .from("user_roles")
    .select("role")
    .eq("user_id", viewer.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("You do not have access to this page");
  return viewer;
}

export type FeedbackRow = {
  id: string;
  kind: string;
  message: string;
  email: string | null;
  pagePath: string | null;
  userAgent: string | null;
  userId: string | null;
  closetId: string | null;
  createdAt: string;
};

export async function listFeedback(input: {
  search?: string | null;
  kind?: string | null;
  limit?: number;
}): Promise<{ items: FeedbackRow[]; total: number }> {
  await requireAdmin();
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 300);
  let query = getAdmin()
    .from("feedback")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(limit);

  const term = input.search?.trim();
  if (term) {
    const safe = term.replace(/[%,()]/g, " ").trim();
    if (safe) query = query.or(`message.ilike.%${safe}%,email.ilike.%${safe}%,page_path.ilike.%${safe}%`);
  }
  if (input.kind && input.kind !== "all") {
    query = query.eq("kind", input.kind as "bug" | "feature" | "design" | "other");
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    total: count ?? data?.length ?? 0,
    items: (data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      message: row.message,
      email: row.email,
      pagePath: row.page_path,
      userAgent: row.user_agent,
      userId: row.user_id,
      closetId: row.closet_id,
      createdAt: row.created_at,
    })),
  };
}

/** Cloudflare's daily free Workers AI allowance, in neurons (resets 00:00 UTC). */
export const CLOUDFLARE_FREE_NEURONS = 10_000;

export type CloudflareUsage =
  | { ok: true; neuronsToday: number; byModel: Array<{ model: string; neurons: number; requests: number }> }
  | { ok: false; reason: string };

export type OwnerBoard = {
  people: {
    accounts: number;
    newAccounts7d: number;
    newAccounts30d: number;
    activeAccounts7d: number;
    activeAccounts30d: number;
    guestClosets: number;
    activeGuests7d: number;
  };
  /** Last 14 days, oldest first. */
  daily: Array<{ day: string; activeClosets: number; renders: number; failed: number; pieces: number }>;
  renders30d: { total: number; succeeded: number; failed: number; medianSeconds: number | null };
  byEngine30d: Array<{ engine: string; count: number }>;
  wardrobe: { pieces: number; added7d: number; owned: number; wishlist: number };
  topRetailers: Array<{ retailer: string; count: number }>;
  stylistMessages7d: number;
  /** One row per account. `name` is their display name, or the part of the email before the @. */
  accounts: Array<{
    code: string;
    name: string;
    signIn: string;
    joined: string;
    pieces: number;
    renders: number;
    renders7d: number;
    lastActive: string | null;
  }>;
  cloudflare: CloudflareUsage;
};

const num = (value: unknown) => Number(value ?? 0);

/** Today's Workers AI use from Cloudflare's GraphQL analytics (needs Account Analytics: Read). */
export async function cloudflareUsage(): Promise<CloudflareUsage> {
  const token = process.env["CLOUDFLARE_AI_TOKEN"];
  const account = process.env["CLOUDFLARE_ACCOUNT_ID"] || process.env["R2_ACCOUNT_ID"];
  if (!token || !account) return { ok: false, reason: "CLOUDFLARE_AI_TOKEN is not set on this deploy" };
  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: `query($a: string!, $d: Date!) { viewer { accounts(filter: {accountTag: $a}) {
          aiInferenceAdaptiveGroups(limit: 50, filter: {date: $d}) {
            count sum { totalNeurons } dimensions { modelId } } } } }`,
        variables: { a: account, d: new Date().toISOString().slice(0, 10) },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as {
      data?: { viewer?: { accounts?: Array<{ aiInferenceAdaptiveGroups?: Array<{
        count: number; sum: { totalNeurons: number }; dimensions: { modelId: string };
      }> }> } } | null;
      errors?: Array<{ message?: string }> | null;
    };
    if (json.errors?.length) {
      const message = json.errors[0]?.message ?? "query failed";
      return {
        ok: false,
        reason: /not authorized/i.test(message)
          ? "The Cloudflare token needs the Account Analytics: Read permission"
          : message,
      };
    }
    const groups = json.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups ?? [];
    const byModel = groups
      .map((group) => ({
        model: group.dimensions.modelId.split("/").pop() ?? group.dimensions.modelId,
        neurons: Math.round(group.sum.totalNeurons),
        requests: group.count,
      }))
      .sort((a, b) => b.neurons - a.neurons);
    return { ok: true, neuronsToday: byModel.reduce((total, row) => total + row.neurons, 0), byModel };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Couldn't reach Cloudflare" };
  }
}

/**
 * Everything the owner needs to see how Drapr is used. Admin-only; reads as
 * the database owner because it counts across every closet. Counts, and each
 * account's name so the owner knows whose closet it is: no full emails, photos
 * or wardrobe items.
 */
export async function loadOwnerBoard(): Promise<OwnerBoard> {
  await requireAdmin();
  const sql = ownerSql();

  const [people, daily, renders, engines, wardrobe, retailers, stylist, accounts, cloudflare] = await Promise.all([
    sql`
      with activity as (
        select closet_id, created_at from public.tryon_jobs
        union all select closet_id, created_at from public.garments
        union all select closet_id, created_at from public.stylist_messages
      ),
      active as (
        select c.id, c.user_id,
               max(a.created_at) filter (where a.created_at > now() - interval '7 days') as last7,
               max(a.created_at) filter (where a.created_at > now() - interval '30 days') as last30
        from public.closets c join activity a on a.closet_id = c.id group by c.id, c.user_id
      )
      select
        (select count(*) from neon_auth."user") as accounts,
        (select count(*) from neon_auth."user" where "createdAt" > now() - interval '7 days') as new7,
        (select count(*) from neon_auth."user" where "createdAt" > now() - interval '30 days') as new30,
        (select count(*) from active where user_id is not null and last7 is not null) as active7,
        (select count(*) from active where user_id is not null and last30 is not null) as active30,
        (select count(*) from public.closets where user_id is null) as guests,
        (select count(*) from active where user_id is null and last7 is not null) as guests7`,
    sql`
      with days as (select generate_series(current_date - 13, current_date, interval '1 day')::date as day)
      select to_char(d.day, 'YYYY-MM-DD') as day,
        (select count(distinct x.closet_id) from (
           select closet_id, created_at from public.tryon_jobs
           union all select closet_id, created_at from public.garments
           union all select closet_id, created_at from public.stylist_messages) x
         where x.created_at::date = d.day) as active,
        (select count(*) from public.tryon_jobs j where j.created_at::date = d.day) as renders,
        (select count(*) from public.tryon_jobs j where j.created_at::date = d.day and j.status = 'failed') as failed,
        (select count(*) from public.garments g where g.created_at::date = d.day) as pieces
      from days d order by d.day`,
    sql`
      select count(*) as total,
        count(*) filter (where status = 'succeeded') as succeeded,
        count(*) filter (where status = 'failed') as failed,
        percentile_cont(0.5) within group (order by extract(epoch from finished_at - started_at))
          filter (where status = 'succeeded' and finished_at is not null and started_at is not null) as median
      from public.tryon_jobs where created_at > now() - interval '30 days'`,
    sql`
      select coalesce(engine::text, 'not run') as engine, count(*) as count
      from public.tryon_jobs where created_at > now() - interval '30 days' group by 1 order by 2 desc`,
    sql`
      select count(*) as pieces,
        count(*) filter (where created_at > now() - interval '7 days') as added7,
        count(*) filter (where acquisition::text = 'owned') as owned,
        count(*) filter (where acquisition::text = 'wishlist') as wishlist
      from public.garments`,
    sql`
      select lower(retailer) as retailer, count(*) as count from public.garments
      where retailer is not null and retailer <> '' group by 1 order by 2 desc limit 8`,
    sql`select count(*) as n from public.stylist_messages where created_at > now() - interval '7 days'`,
    sql`
      select left(md5(u.id::text), 6) as code,
        coalesce(
          (select nullif(trim(p.display_name), '') from public.profiles p where p.user_id = u.id),
          nullif(trim(u.name), ''),
          split_part(u.email, '@', 1)) as name,
        coalesce((select string_agg(distinct a."providerId", ', ') from neon_auth.account a where a."userId" = u.id), 'email') as sign_in,
        u."createdAt" as joined,
        (select count(*) from public.garments g where g.closet_id = c.id) as pieces,
        (select count(*) from public.tryon_jobs j where j.closet_id = c.id) as renders,
        (select count(*) from public.tryon_jobs j where j.closet_id = c.id and j.created_at > now() - interval '7 days') as renders7,
        greatest(
          (select max(created_at) from public.tryon_jobs j where j.closet_id = c.id),
          (select max(created_at) from public.garments g where g.closet_id = c.id),
          (select max(created_at) from public.stylist_messages m where m.closet_id = c.id)) as last_active
      from neon_auth."user" u left join public.closets c on c.user_id = u.id
      order by last_active desc nulls last`,
    cloudflareUsage(),
  ]);

  const p = people[0] ?? {};
  const r = renders[0] ?? {};
  const w = wardrobe[0] ?? {};
  return {
    people: {
      accounts: num(p["accounts"]),
      newAccounts7d: num(p["new7"]),
      newAccounts30d: num(p["new30"]),
      activeAccounts7d: num(p["active7"]),
      activeAccounts30d: num(p["active30"]),
      guestClosets: num(p["guests"]),
      activeGuests7d: num(p["guests7"]),
    },
    daily: daily.map((row) => ({
      day: String(row["day"]),
      activeClosets: num(row["active"]),
      renders: num(row["renders"]),
      failed: num(row["failed"]),
      pieces: num(row["pieces"]),
    })),
    renders30d: {
      total: num(r["total"]),
      succeeded: num(r["succeeded"]),
      failed: num(r["failed"]),
      medianSeconds: r["median"] == null ? null : Math.round(Number(r["median"])),
    },
    byEngine30d: engines.map((row) => ({ engine: String(row["engine"]), count: num(row["count"]) })),
    wardrobe: { pieces: num(w["pieces"]), added7d: num(w["added7"]), owned: num(w["owned"]), wishlist: num(w["wishlist"]) },
    topRetailers: retailers.map((row) => ({ retailer: String(row["retailer"]), count: num(row["count"]) })),
    stylistMessages7d: num(stylist[0]?.["n"]),
    accounts: accounts.map((row) => ({
      code: String(row["code"]),
      name: String(row["name"] ?? ""),
      signIn: String(row["sign_in"]),
      joined: new Date(String(row["joined"])).toISOString(),
      pieces: num(row["pieces"]),
      renders: num(row["renders"]),
      renders7d: num(row["renders7"]),
      lastActive: row["last_active"] ? new Date(String(row["last_active"])).toISOString() : null,
    })),
    cloudflare,
  };
}
