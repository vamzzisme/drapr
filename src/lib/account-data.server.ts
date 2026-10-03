import { requireViewer } from "./auth.server";
import { forgetCloset, requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { removeObject } from "./storage.server";

/** Every stored file that belongs to a closet: originals, thumbnails, renders, chat and rating photos. */
async function closetFiles(closetId: string): Promise<string[]> {
  const admin = getAdmin();
  const [garments, photos, jobs, messages, ratings] = await Promise.all([
    admin.from("garments").select("image_key, thumb_key").eq("closet_id", closetId),
    admin.from("body_photos").select("image_key, thumb_key").eq("closet_id", closetId),
    admin.from("tryon_jobs").select("result_key, thumb_key").eq("closet_id", closetId),
    admin.from("stylist_messages").select("image_key").eq("closet_id", closetId),
    admin.from("outfit_ratings").select("image_key").eq("closet_id", closetId),
  ]);
  const failed = [garments, photos, jobs, messages, ratings].find((result) => result.error);
  if (failed?.error) throw new Error(`Couldn't list your files (${failed.error.message})`);

  const keys = [
    ...(garments.data ?? []).flatMap((row) => [row.image_key, row.thumb_key]),
    ...(photos.data ?? []).flatMap((row) => [row.image_key, row.thumb_key]),
    ...(jobs.data ?? []).flatMap((row) => [row.result_key, row.thumb_key]),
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
  const { error } = process.env["SUPABASE_SERVICE_ROLE_KEY"]
    ? await admin.rpc("delete_account", { p_user: viewer.userId })
    : await admin.rpc("delete_my_account");
  if (error) throw new Error(`Couldn't delete your account (${error.message})`);

  await forgetCloset(viewer.userId);
  return { deleted: true };
}
