import { requireViewer } from "./auth.server";
import { forgetCloset, requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { removeObject, signedUrl } from "./storage.server";

/** Every stored file that belongs to a closet: originals, thumbnails, renders, chat and rating photos. */
export async function closetFiles(closetId: string): Promise<string[]> {
  const admin = getAdmin();
  const [garments, photos, jobs, messages, ratings] = await Promise.all([
    admin.from("garments").select("image_key, thumb_key").eq("closet_id", closetId),
    admin.from("body_photos").select("image_key, thumb_key").eq("closet_id", closetId),
    admin.from("tryon_jobs").select("result_key, thumb_key, detail_key").eq("closet_id", closetId),
    admin.from("stylist_messages").select("image_key").eq("closet_id", closetId),
    admin.from("outfit_ratings").select("image_key").eq("closet_id", closetId),
  ]);
  const failed = [garments, photos, jobs, messages, ratings].find((result) => result.error);
  if (failed?.error) throw new Error(`Couldn't list your files (${failed.error.message})`);

  const keys = [
    ...(garments.data ?? []).flatMap((row) => [row.image_key, row.thumb_key]),
    ...(photos.data ?? []).flatMap((row) => [row.image_key, row.thumb_key]),
    ...(jobs.data ?? []).flatMap((row) => [row.result_key, row.thumb_key, row.detail_key]),
    ...(messages.data ?? []).map((row) => row.image_key),
    ...(ratings.data ?? []).map((row) => row.image_key),
  ];
  return [...new Set(keys.filter((key): key is string => Boolean(key)))];
}

/**
 * Permanently deletes the signed-in account: every stored file first, then
 * every row and the auth user in one database call. Files go first so a
 * failure leaves the account intact and the user can simply try again,
 * instead of orphaning photos nobody can reach any more.
 */
export async function deleteAccount(): Promise<{ deleted: true }> {
  const viewer = await requireViewer();
  const closetId = await requireClosetId();

  const files = await closetFiles(closetId);
  const results = await Promise.allSettled(files.map((key) => removeObject(key)));
  const stuck = results.filter((result) => result.status === "rejected").length;
  if (stuck) throw new Error(`Couldn't remove ${stuck} of your files. Nothing was deleted; try again.`);

  const admin = getAdmin();
  // Deletes every row and the Neon Auth user in one SECURITY DEFINER call.
  const { error } = await admin.rpc("delete_my_account");
  if (error) throw new Error(`Couldn't delete your account (${error.message})`);

  await forgetCloset(viewer.userId);
  return { deleted: true };
}

/** Removes files, ignoring ones already gone. */
async function removeAll(keys: Array<string | null | undefined>) {
  await Promise.all(
    [...new Set(keys)]
      .filter((key): key is string => !!key)
      .map((key) => removeObject(key).catch(() => undefined)),
  );
}

/** Deletes every try-on render in the closet, files included - lists only show the latest. */
export async function deleteAllTryOns(): Promise<{ deleted: number }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin.from("tryon_jobs").select("result_key, thumb_key, detail_key").eq("closet_id", closetId);
  const { error } = await admin.from("tryon_jobs").delete().eq("closet_id", closetId);
  if (error) throw new Error(`Couldn't delete your try-ons (${error.message})`);
  await removeAll((data ?? []).flatMap((row) => [row.result_key, row.thumb_key, row.detail_key]));
  return { deleted: data?.length ?? 0 };
}

/** Deletes every stylist chat and outfit rating, photos included. */
export async function deleteAllChats(): Promise<{ deleted: number }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const [messages, ratings, chats] = await Promise.all([
    admin.from("stylist_messages").select("image_key").eq("closet_id", closetId),
    admin.from("outfit_ratings").select("image_key").eq("closet_id", closetId),
    admin.from("stylist_chats").select("id").eq("closet_id", closetId),
  ]);
  // Messages first: rows from before chats existed have no chat to cascade from.
  for (const table of ["stylist_messages", "outfit_ratings", "stylist_chats"] as const) {
    const { error } = await admin.from(table).delete().eq("closet_id", closetId);
    if (error) throw new Error(`Couldn't delete your chats (${error.message})`);
  }
  await removeAll([
    ...(messages.data ?? []).map((row) => row.image_key),
    ...(ratings.data ?? []).map((row) => row.image_key),
  ]);
  return { deleted: chats.data?.length ?? 0 };
}

/** Adds a `<name>_url` link beside every stored `<name>_key`, so photos can be downloaded. */
async function withLinks(rows: Array<Record<string, unknown>>) {
  return Promise.all(
    rows.map(async (row) => {
      const out: Record<string, unknown> = { ...row };
      for (const [column, value] of Object.entries(row)) {
        if (!column.endsWith("_key") || typeof value !== "string") continue;
        out[`${column.slice(0, -4)}_url`] = await signedUrl(value).catch(() => null);
      }
      return out;
    }),
  );
}

/**
 * Everything Drapr stores about the signed-in person, as one JSON document.
 * Photos come as signed links (valid for a few hours) rather than inline bytes.
 * Saved AI keys are never exported, only whether one exists.
 */
export async function exportMyData(): Promise<Record<string, unknown>> {
  const viewer = await requireViewer();
  const closetId = await requireClosetId();
  const admin = getAdmin();
  type ClosetTable =
    | "garments"
    | "body_photos"
    | "tryon_jobs"
    | "stylist_chats"
    | "stylist_messages"
    | "outfit_ratings"
    | "stylist_reports"
    | "fitting_room_state";
  const byCloset = (table: ClosetTable) => admin.from(table).select("*").eq("closet_id", closetId);

  const [
    profile,
    garments,
    bodyPhotos,
    outfits,
    tryOns,
    chats,
    messages,
    ratings,
    reports,
    fittingRoom,
    settings,
    feedback,
    tokens,
  ] = await Promise.all([
    admin.from("profiles").select("*").eq("user_id", viewer.userId).maybeSingle(),
    byCloset("garments"),
    byCloset("body_photos"),
    admin.from("outfits").select("*, outfit_pieces(garment_id, position)").eq("closet_id", closetId),
    byCloset("tryon_jobs"),
    byCloset("stylist_chats"),
    byCloset("stylist_messages"),
    byCloset("outfit_ratings"),
    byCloset("stylist_reports"),
    byCloset("fitting_room_state"),
    admin.from("closet_ai_keys").select("preferred_engine, openai_key, gemini_key, auto_delete_tryons").eq("closet_id", closetId).maybeSingle(),
    admin.from("feedback").select("kind, message, page_path, created_at").eq("user_id", viewer.userId),
    admin.from("extension_tokens").select("label, created_at, last_used_at, revoked_at").eq("user_id", viewer.userId),
  ]);
  const rows = (result: { data: unknown }) => (result.data ?? []) as Array<Record<string, unknown>>;

  return {
    exportedAt: new Date().toISOString(),
    note: "Photo links expire a few hours after export. Saved AI keys are not included.",
    account: { email: viewer.email, profile: profile.data ?? null },
    settings: settings.data
      ? {
          preferredEngine: settings.data.preferred_engine,
          hasOpenAiKey: Boolean(settings.data.openai_key),
          hasGeminiKey: Boolean(settings.data.gemini_key),
          autoDeleteTryOns: settings.data.auto_delete_tryons,
        }
      : null,
    garments: await withLinks(rows(garments)),
    bodyPhotos: await withLinks(rows(bodyPhotos)),
    looks: rows(outfits),
    tryOns: await withLinks(rows(tryOns)),
    stylistChats: rows(chats),
    stylistMessages: await withLinks(rows(messages)),
    outfitRatings: await withLinks(rows(ratings)),
    styleNotes: rows(reports),
    fittingRoom: rows(fittingRoom),
    feedback: rows(feedback),
    extensionTokens: rows(tokens),
  };
}
