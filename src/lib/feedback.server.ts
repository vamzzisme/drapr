import { getViewer } from "./auth.server";
import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";

export type FeedbackKind = "bug" | "feature" | "design" | "other";

export async function submitFeedback(input: {
  kind: FeedbackKind;
  message: string;
  email?: string | null | undefined;
  pagePath?: string | null | undefined;
  userAgent?: string | null | undefined;
}) {
  const [closetId, viewer] = await Promise.all([
    requireClosetId().catch(() => null),
    getViewer().catch(() => null),
  ]);

  const { error } = await getAdmin().from("feedback").insert({
    closet_id: closetId,
    user_id: viewer?.userId ?? null,
    email: input.email?.trim() || viewer?.email || null,
    kind: input.kind,
    message: input.message.trim(),
    page_path: input.pagePath ?? null,
    user_agent: input.userAgent?.slice(0, 400) ?? null,
  });
  if (error) throw new Error(error.message);
  return { ok: true as const };
}

/**
 * Engine fallbacks (BYOK quota, provider outages) are filed into the owner's
 * feedback inbox rather than shown to the person wearing the outfit. The
 * affected person is referenced by user id only, never by email; the inbox
 * address comes from OWNER_EMAIL so it isn't baked into the code.
 */
export async function reportEngineFailures(input: {
  jobId: string;
  engine: string;
  failures: Array<{ engine: string; message: string }>;
}) {
  if (!input.failures.length) return;
  const closetId = await requireClosetId().catch(() => null);
  const viewer = await getViewer().catch(() => null);

  await getAdmin()
    .from("feedback")
    .insert({
      closet_id: closetId,
      user_id: viewer?.userId ?? null,
      email: process.env["OWNER_EMAIL"] || null,
      kind: "bug",
      message: [
        `Engine fallback on job ${input.jobId} - rendered with ${input.engine}.`,
        ...input.failures.map((f) => `${f.engine}: ${f.message}`),
      ].join("\n"),
      page_path: "/try-on",
      user_agent: "system:tryon-engine",
    });
}
