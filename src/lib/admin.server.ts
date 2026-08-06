import { requireViewer } from "./auth.server";
import { getAdmin } from "./db.server";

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

export type UsageStats = {
  totalRenders: number;
  rendersLast30Days: number;
  succeeded: number;
  failed: number;
  byEngine: Array<{ engine: string; count: number }>;
  taggedGarments: number;
  closets: number;
  feedbackCount: number;
};

/** Aggregate AI/render usage for the admin dashboard. */
export async function loadUsageStats(): Promise<UsageStats> {
  await requireAdmin();
  const admin = getAdmin();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [jobsRes, garmentsRes, closetsRes, feedbackRes] = await Promise.all([
    admin.from("tryon_jobs").select("status, engine, created_at").limit(5000),
    admin.from("garments").select("id", { count: "exact", head: true }),
    admin.from("closets").select("id", { count: "exact", head: true }),
    admin.from("feedback").select("id", { count: "exact", head: true }),
  ]);
  if (jobsRes.error) throw new Error(jobsRes.error.message);

  const jobs = jobsRes.data ?? [];
  const engineCounts = new Map<string, number>();
  let succeeded = 0;
  let failed = 0;
  let recent = 0;
  for (const job of jobs) {
    const engine = job.engine ?? "not run";
    engineCounts.set(engine, (engineCounts.get(engine) ?? 0) + 1);
    if (job.status === "succeeded") succeeded += 1;
    if (job.status === "failed") failed += 1;
    if (job.created_at >= since) recent += 1;
  }

  return {
    totalRenders: jobs.length,
    rendersLast30Days: recent,
    succeeded,
    failed,
    byEngine: [...engineCounts.entries()]
      .map(([engine, count]) => ({ engine, count }))
      .sort((a, b) => b.count - a.count),
    taggedGarments: garmentsRes.count ?? 0,
    closets: closetsRes.count ?? 0,
    feedbackCount: feedbackRes.count ?? 0,
  };
}
