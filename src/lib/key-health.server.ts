import { getAdmin } from "./db.server";

export type OwnKeyProvider = "gemini" | "openai";

/**
 * Records that the closet's own key failed and Drapr's keys covered for it,
 * so the app can ask the owner for a new key. Best-effort: never fails a call.
 */
export async function noteKeyIssue(
  closetId: string,
  provider: OwnKeyProvider,
  reason: string,
): Promise<void> {
  const label = provider === "gemini" ? "Gemini" : "OpenAI";
  try {
    await getAdmin()
      .from("closet_ai_keys")
      .update({
        key_issue: `${label}: ${reason}`.slice(0, 300),
        key_issue_at: new Date().toISOString(),
      })
      .eq("closet_id", closetId);
  } catch {
    // Losing the warning is better than failing the user's request.
  }
}

/** Clears the warning once the closet's own key works again. */
export async function clearKeyIssue(closetId: string): Promise<void> {
  try {
    await getAdmin()
      .from("closet_ai_keys")
      .update({ key_issue: null, key_issue_at: null })
      .eq("closet_id", closetId)
      .not("key_issue", "is", null);
  } catch {
    // Best-effort, like noteKeyIssue.
  }
}
