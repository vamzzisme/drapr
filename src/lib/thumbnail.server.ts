import { putObject } from "./storage.server";

/** Long edge of grid thumbnails - tiles never draw wider than ~300 css px. */
const THUMB_EDGE = 480;

/**
 * Makes a small copy of an image for grids and rails, stored next to the
 * original. JPEG (photon's WebP encoder is lossless - bigger than the source),
 * except cut-out garments with transparency, which stay PNG so they keep it.
 * Returns the thumbnail's key, or null if it couldn't be made (callers then
 * just keep using the full image).
 */
export async function storeThumbnail(key: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const { PhotonImage, resize, SamplingFilter } = await import("@cf-wasm/photon");
    const image = PhotonImage.new_from_byteslice(bytes);
    try {
      const scale = Math.min(1, THUMB_EDGE / Math.max(image.get_width(), image.get_height()));
      const small =
        scale < 1
          ? resize(
              image,
              Math.max(1, Math.round(image.get_width() * scale)),
              Math.max(1, Math.round(image.get_height() * scale)),
              SamplingFilter.Lanczos3,
            )
          : image;
      try {
        const pixels = small.get_raw_pixels();
        let transparent = false;
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i]! < 250) {
            transparent = true;
            break;
          }
        }
        const base = key.replace(/\.[a-z0-9+]+$/i, "");
        const thumbKey = `${base}.thumb.${transparent ? "png" : "jpg"}`;
        const out = transparent ? small.get_bytes() : small.get_bytes_jpeg(80);
        await putObject(thumbKey, out, transparent ? "image/png" : "image/jpeg");
        return thumbKey;
      } finally {
        if (small !== image) small.free();
      }
    } finally {
      image.free();
    }
  } catch (error) {
    console.error("[thumbnail] failed for", key, error);
    return null;
  }
}

/** How many older images get a thumbnail per call - keeps each request short. */
const BACKFILL_BATCH = 20;

/**
 * Gives images stored before thumbnails existed a thumbnail, a batch at a
 * time. Called quietly from the app after the wardrobe loads.
 */
export async function backfillThumbnails(): Promise<{ made: number; remaining: boolean }> {
  const [{ requireClosetId }, { getAdmin }, { resolveImage }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
    import("./storage.server"),
  ]);
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const [garments, photos, jobs] = await Promise.all([
    admin
      .from("garments")
      .select("id, image_key")
      .eq("closet_id", closetId)
      .is("thumb_key", null)
      .not("image_key", "is", null)
      .limit(BACKFILL_BATCH),
    admin
      .from("body_photos")
      .select("id, image_key")
      .eq("closet_id", closetId)
      .is("thumb_key", null)
      .not("image_key", "is", null)
      .limit(BACKFILL_BATCH),
    admin
      .from("tryon_jobs")
      .select("id, image_key:result_key")
      .eq("closet_id", closetId)
      .eq("status", "succeeded")
      .is("thumb_key", null)
      .not("result_key", "is", null)
      .not("result_key", "like", "%.svg")
      .limit(BACKFILL_BATCH),
  ]);

  const work = [
    ...(garments.data ?? []).map((row) => ({ table: "garments" as const, ...row })),
    ...(photos.data ?? []).map((row) => ({ table: "body_photos" as const, ...row })),
    ...(jobs.data ?? []).map((row) => ({ table: "tryon_jobs" as const, ...row })),
  ];
  const batch = work.slice(0, BACKFILL_BATCH);

  const results = await Promise.all(
    batch.map(async (row) => {
      try {
        const src = await resolveImage(row.image_key, null);
        if (!src) return false;
        const response = await fetch(src);
        if (!response.ok) return false;
        const thumbKey = await storeThumbnail(row.image_key!, new Uint8Array(await response.arrayBuffer()));
        if (!thumbKey) return false;
        await admin.from(row.table).update({ thumb_key: thumbKey }).eq("id", row.id).eq("closet_id", closetId);
        return true;
      } catch {
        return false;
      }
    }),
  );
  return { made: results.filter(Boolean).length, remaining: work.length > batch.length };
}
