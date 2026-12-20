import { isCloseUp, isExtraShot, MAX_EXTRA_SHOTS, MAX_FULL_SHOTS } from "./body-shots";
import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { decodeDataUrl, putObject, removeObject, resolveImage, storageBackend } from "./storage.server";
import { completedSuffix, completionOf, type PieceLength } from "./piece-length";
import { stripMetadata } from "./strip-metadata";
import type { TryOnEngine } from "./tryon/types";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type GarmentRow = Tables["garments"]["Row"];
export type BodyPhotoRow = Tables["body_photos"]["Row"];
export type OutfitRow = Tables["outfits"]["Row"];
export type TryOnJobRow = Tables["tryon_jobs"]["Row"];

/** `thumbSrc` is a small copy for grids and rails; it falls back to the full image. */
export type Garment = Omit<GarmentRow, "image_key" | "thumb_key"> & {
  imageSrc: string | null;
  thumbSrc: string | null;
  /** The photo was made with "Complete this piece", so there's nothing left to complete. */
  completed: boolean;
  /** The sleeve or leg length chosen when it was completed; drapes and styling follow it. */
  pieceLength: PieceLength | null;
};
export type BodyPhoto = Omit<BodyPhotoRow, "image_key" | "thumb_key"> & {
  imageSrc: string | null;
  thumbSrc: string | null;
};
export type Outfit = OutfitRow & { pieces: Garment[] };
/** The pieces used in a render, with their optional shopping details. */
export type TryOnPieceDetail = {
  id: string;
  name: string;
  brand: string | null;
  colour: string | null;
  category: string;
  imageSrc: string | null;
  sourceUrl: string | null;
  retailer: string | null;
  price: number | null;
  currency: string | null;
  size: string | null;
  acquisition: string;
  note: string | null;
};
export type TryOnJob = Omit<TryOnJobRow, "result_key" | "thumb_key" | "detail_key"> & {
  resultSrc: string | null;
  /** Close-ups of the extras (face, wrist, feet) stacked in one strip, when there are any. */
  detailSrc: string | null;
  /** Small copy of the render for cards; falls back to the full render. */
  resultThumb: string | null;
  garmentName: string | null;
  garmentImage: string | null;
  pieces: TryOnPieceDetail[];
  noteOverall: string | null;
  /** 1-10 for how the render suits the wearer; null for older or unrated jobs. */
  noteScore: number | null;
  /** Rendered, but the browser hasn't put the face back yet: listed as running meanwhile. */
  finishing: boolean;
};

export type GarmentInput = {
  name: string;
  brand?: string | null | undefined;
  category: Database["public"]["Enums"]["garment_category"];
  colour?: string | null | undefined;
  season: Database["public"]["Enums"]["garment_season"];
  occasion: Database["public"]["Enums"]["garment_occasion"];
  fitFor?: "men" | "women" | "unisex" | undefined;
  notes?: string | null | undefined;
  imageDataUrl?: string | null | undefined;
  /** Set when `imageDataUrl` came from "Complete this piece", with the length it was completed with. */
  completed?: { length?: PieceLength | null | undefined } | null | undefined;
  /** Optional shopping details - only link-imported pieces carry these. */
  sourceUrl?: string | null | undefined;
  retailer?: string | null | undefined;
  price?: number | null | undefined;
  currency?: string | null | undefined;
  size?: string | null | undefined;
  acquisition?: "owned" | "wishlist" | undefined;
};

function fail(message: string | undefined, fallback: string): never {
  throw new Error(message ?? fallback);
}

/** Normalises the optional commerce block shared by create and update. */
function commerceFields(input: GarmentInput) {
  const price = typeof input.price === "number" && input.price > 0 ? input.price : null;
  return {
    source_url: input.sourceUrl?.trim() || null,
    retailer: input.retailer?.trim() || null,
    price,
    currency: price ? (input.currency?.trim().toUpperCase().slice(0, 3) || null) : null,
    size: input.size?.trim() || null,
    last_priced_at: price ? new Date().toISOString() : null,
    acquisition: input.acquisition ?? "owned",
  };
}

export async function storeImage(prefix: string, dataUrl: string): Promise<string> {
  return (await storeImageWithThumb(prefix, dataUrl, false)).key;
}

/** Stores an image and, for anything shown in grids, a small thumbnail beside it. */
export async function storeImageWithThumb(
  prefix: string,
  dataUrl: string,
  withThumb = true,
  /** Added to the file name before the extension, like `completedSuffix()`. */
  suffix = "",
): Promise<{ key: string; thumbKey: string | null }> {
  const decoded = decodeDataUrl(dataUrl);
  const { contentType } = decoded;
  const bytes = stripMetadata(decoded.bytes);
  const ext = (contentType.split("/")[1] ?? "png").replace("+xml", "");
  const key = `${prefix}/${crypto.randomUUID()}${suffix}.${ext}`;
  const [, thumbKey] = await Promise.all([
    putObject(key, bytes, contentType),
    withThumb
      ? import("./thumbnail.server").then(({ storeThumbnail }) => storeThumbnail(key, bytes))
      : Promise.resolve(null),
  ]);
  return { key, thumbKey };
}

/** Removes stored files (an image and its thumbnail); a missing file is not an error. */
export async function removeObjects(...keys: Array<string | null | undefined>) {
  await Promise.all(
    keys.filter((key): key is string => !!key).map((key) => removeObject(key).catch(() => undefined)),
  );
}

/* ----------------------------- reads ----------------------------- */

export async function loadWardrobe() {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const [garmentsRes, photosRes, outfitsRes] = await Promise.all([
    admin.from("garments").select("*").eq("closet_id", closetId).order("created_at", { ascending: false }),
    admin.from("body_photos").select("*").eq("closet_id", closetId).order("created_at", { ascending: false }),
    admin
      .from("outfits")
      .select("*, outfit_pieces(position, garments(*))")
      .eq("closet_id", closetId)
      .order("created_at", { ascending: false }),
  ]);

  if (garmentsRes.error) fail(garmentsRes.error.message, "Could not load garments");
  if (photosRes.error) fail(photosRes.error.message, "Could not load photos");
  if (outfitsRes.error) fail(outfitsRes.error.message, "Could not load outfits");

  // Every image is signed once: Looks reuse the garments resolved here.
  const [garments, bodyPhotos] = await Promise.all([
    Promise.all((garmentsRes.data ?? []).map(toGarment)),
    Promise.all((photosRes.data ?? []).map(toBodyPhoto)),
  ]);
  const byId = new Map(garments.map((garment) => [garment.id, garment]));

  const outfits: Outfit[] = await Promise.all(
    (outfitsRes.data ?? []).map(async (row) => {
      const { outfit_pieces: pieces, ...outfit } = row as OutfitRow & {
        outfit_pieces: Array<{ position: number; garments: GarmentRow | null }>;
      };
      const ordered = [...(pieces ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((piece) => piece.garments)
        .filter((garment): garment is GarmentRow => Boolean(garment));
      return {
        ...outfit,
        pieces: await Promise.all(
          ordered.map((garment) => byId.get(garment.id) ?? toGarment(garment)),
        ),
      };
    }),
  );

  return { closetId, garments, bodyPhotos, outfits, backend: storageBackend() };
}

async function toGarment(row: GarmentRow): Promise<Garment> {
  const { image_key: key, thumb_key: thumbKey, ...rest } = row;
  const [imageSrc, thumbSrc] = await Promise.all([
    resolveImage(key, row.image_url),
    thumbKey ? resolveImage(thumbKey, null) : Promise.resolve(null),
  ]);
  const completion = completionOf(key);
  return { ...rest, imageSrc, thumbSrc: thumbSrc ?? imageSrc, completed: !!completion, pieceLength: completion?.length ?? null };
}

/** Where a piece's photo is stored: a completed one carries its length in the name. */
const garmentImage = (input: GarmentInput, dataUrl: string) =>
  storeImageWithThumb("garments", dataUrl, true, input.completed ? completedSuffix(input.completed.length) : "");

async function toBodyPhoto(row: BodyPhotoRow): Promise<BodyPhoto> {
  const { image_key: key, thumb_key: thumbKey, ...rest } = row;
  const [imageSrc, thumbSrc] = await Promise.all([
    resolveImage(key, row.image_url),
    thumbKey ? resolveImage(thumbKey, null) : Promise.resolve(null),
  ]);
  return { ...rest, imageSrc, thumbSrc: thumbSrc ?? imageSrc };
}

export async function loadSettings() {
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("closet_ai_keys")
    // "*" so a column a pending migration adds reads as missing (off), not as an error.
    .select("*")
    .eq("closet_id", closetId)
    .maybeSingle();

  return {
    // Only your own keys are a choice; everything else renders with Drapr Free.
    preferredEngine: (data?.preferred_engine === "gemini_byok" || data?.preferred_engine === "openai_byok"
      ? data.preferred_engine
      : "cloudflare_klein") as TryOnEngine,
    hasOpenAiKey: Boolean(data?.openai_key),
    hasGeminiKey: Boolean(data?.gemini_key),
    keysUpdatedAt: data?.updated_at ?? null,
    /** Set when the closet's own key failed and Drapr's keys covered for it. */
    keyIssue: data?.key_issue ?? null,
    keyIssueAt: data?.key_issue_at ?? null,
    /** Opt-in: the daily purge deletes unsaved try-ons older than 15 days (retention.server.ts). */
    autoDeleteTryOns: data?.auto_delete_tryons ?? false,
    /** Opt-in (P12): the stylist reads colouring, face shape and build from the client's photo. */
    appearanceRead: data?.appearance_read ?? false,
    /** Opt-in (P13): saved measurements go to the try-on engines. */
    shareMeasurements: data?.share_measurements ?? false,
    backend: storageBackend(),
  };
}

export async function saveSettings(input: {
  preferredEngine: TryOnEngine;
  openaiKey?: string | null | undefined;
  geminiKey?: string | null | undefined;
  autoDeleteTryOns?: boolean | undefined;
  appearanceRead?: boolean | undefined;
  shareMeasurements?: boolean | undefined;
}) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const payload: Tables["closet_ai_keys"]["Insert"] = {
    closet_id: closetId,
    preferred_engine: input.preferredEngine,
    updated_at: new Date().toISOString(),
  };
  if (input.autoDeleteTryOns !== undefined) payload.auto_delete_tryons = input.autoDeleteTryOns;
  if (input.appearanceRead !== undefined) payload.appearance_read = input.appearanceRead;
  if (input.shareMeasurements !== undefined) payload.share_measurements = input.shareMeasurements;
  const { encryptSecret } = await import("./secret-box.server");
  if (input.openaiKey !== undefined) {
    payload.openai_key = input.openaiKey ? await encryptSecret(input.openaiKey.trim()) : null;
  }
  if (input.geminiKey !== undefined) {
    payload.gemini_key = input.geminiKey ? await encryptSecret(input.geminiKey.trim()) : null;
  }
  // A new or removed key starts with a clean slate.
  if (input.openaiKey !== undefined || input.geminiKey !== undefined) {
    payload.key_issue = null;
    payload.key_issue_at = null;
  }
  const { error } = await admin.from("closet_ai_keys").upsert(payload, { onConflict: "closet_id" });
  if (error) fail(error.message, "Could not save settings");
  if (input.appearanceRead === false) {
    const { forgetAppearanceRead } = await import("./stylist.server");
    await forgetAppearanceRead();
  }
  return loadSettings();
}

/* ---------------------------- garments ---------------------------- */

export async function createGarment(input: GarmentInput) {
  const closetId = await requireClosetId();
  const stored = input.imageDataUrl ? await garmentImage(input, input.imageDataUrl) : null;

  const { data, error } = await getAdmin()
    .from("garments")
    .insert({
      closet_id: closetId,
      name: input.name.trim(),
      brand: input.brand?.trim() || null,
      category: input.category,
      colour: input.colour?.trim() || null,
      season: input.season,
      occasion: input.occasion,
    ...(input.fitFor ? { fit_for: input.fitFor } : {}),
      fit_for: input.fitFor ?? "unisex",
      notes: input.notes?.trim() || null,
      image_key: stored?.key ?? null,
      thumb_key: stored?.thumbKey ?? null,
      ...commerceFields(input),
    })
    .select("*")
    .single();
  if (error || !data) fail(error?.message, "Could not save this piece");
  return toGarment(data);
}

/**
 * Files several pieces read from one reference photo. Each piece keeps its own
 * cropped image; identical images are still uploaded only once.
 */
export async function createGarments(pieces: GarmentInput[]) {
  const closetId = await requireClosetId();
  const keys = new Map<string, Promise<{ key: string; thumbKey: string | null }>>();
  const keyFor = (piece: GarmentInput, image: string) => {
    const id = `${piece.completed ? completedSuffix(piece.completed.length) : ""}|${image}`;
    if (!keys.has(id)) keys.set(id, garmentImage(piece, image));
    return keys.get(id)!;
  };
  const imageKeys = await Promise.all(
    pieces.map((piece) => (piece.imageDataUrl ? keyFor(piece, piece.imageDataUrl) : null)),
  );

  const rows = pieces.map((piece, index) => ({
    closet_id: closetId,
    name: piece.name.trim(),
    brand: piece.brand?.trim() || null,
    category: piece.category,
    colour: piece.colour?.trim() || null,
    season: piece.season,
    occasion: piece.occasion,
    fit_for: piece.fitFor ?? "unisex",
    notes: piece.notes?.trim() || null,
    image_key: imageKeys[index]?.key ?? null,
    thumb_key: imageKeys[index]?.thumbKey ?? null,
    ...commerceFields(piece),
  }));

  const { data, error } = await getAdmin().from("garments").insert(rows).select("*");
  if (error || !data) fail(error?.message, "Could not save those pieces");
  return Promise.all(data.map(toGarment));
}

/**
 * A piece's photo as a data URL, for the browser to cut the garment out of
 * before a try-on. Null when it already has a cut-out.
 */
export async function garmentForCutout(id: string): Promise<{ imageDataUrl: string; category: string } | null> {
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("garments")
    .select("image_key, image_url, category, cutout_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!data || data.cutout_key || !data.image_key) return null;
  const { storedDataUrl } = await import("./storage.server");
  const imageDataUrl = await storedDataUrl(data.image_key, data.image_url ?? null);
  return imageDataUrl ? { imageDataUrl, category: data.category } : null;
}

/** Saves the cut-out the drape engine gets; the wardrobe keeps showing the photo. */
export async function saveGarmentCutout(input: { id: string; imageDataUrl: string }): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("garments")
    .select("cutout_key")
    .eq("id", input.id)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!data) throw new Error("That piece no longer exists");
  if (data.cutout_key) return { id: input.id };
  const stored = await storeImageWithThumb("garments", input.imageDataUrl);
  const { error } = await admin
    .from("garments")
    .update({ cutout_key: stored.key })
    .eq("id", input.id)
    .eq("closet_id", closetId);
  if (error) {
    await removeObjects(stored.key, stored.thumbKey);
    throw new Error("Couldn't save the cut-out");
  }
  await removeObjects(stored.thumbKey);
  return { id: input.id };
}

export async function updateGarment(input: GarmentInput & { id: string }) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const patch: Tables["garments"]["Update"] = {
    name: input.name.trim(),
    brand: input.brand?.trim() || null,
    category: input.category,
    colour: input.colour?.trim() || null,
    season: input.season,
    occasion: input.occasion,
    ...(input.fitFor ? { fit_for: input.fitFor } : {}),
    notes: input.notes?.trim() || null,
    updated_at: new Date().toISOString(),
    ...commerceFields(input),
  };
  const previous = input.imageDataUrl ? await garmentKeys(input.id, closetId) : null;
  if (input.imageDataUrl) {
    const stored = await garmentImage(input, input.imageDataUrl);
    patch.image_key = stored.key;
    patch.thumb_key = stored.thumbKey;
    // Drapes use the cut-out before the photo, so the old one has to go with the old photo.
    patch.cutout_key = null;
  }

  const { data, error } = await admin
    .from("garments")
    .update(patch)
    .eq("id", input.id)
    .eq("closet_id", closetId)
    .select("*")
    .single();
  if (error || !data) fail(error?.message, "Could not update this piece");
  await removeReplaced(previous, data);
  return toGarment(data);
}

/** A garment's current photo keys, read before a replace so the old files can go. */
async function garmentKeys(id: string, closetId: string) {
  const { data } = await getAdmin()
    .from("garments")
    .select("image_key, thumb_key, cutout_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  return data;
}

/** Removes the files a photo replace left behind (only ones the row no longer names). */
async function removeReplaced(
  previous: { image_key: string | null; thumb_key: string | null; cutout_key?: string | null } | null,
  current: { image_key: string | null; thumb_key: string | null; cutout_key?: string | null },
) {
  if (!previous) return;
  const keep = new Set([current.image_key, current.thumb_key, current.cutout_key]);
  await removeObjects(
    ...[previous.image_key, previous.thumb_key, previous.cutout_key].filter((key) => key && !keep.has(key)),
  );
}

export async function toggleGarmentFavourite(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: current } = await admin
    .from("garments")
    .select("is_favourite")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!current) fail(undefined, "That piece is no longer in your closet");

  const { data, error } = await admin
    .from("garments")
    .update({ is_favourite: !current.is_favourite, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("closet_id", closetId)
    .select("*")
    .single();
  if (error || !data) fail(error?.message, "Could not update this piece");
  return toGarment(data);
}

/** A saved piece's photo as a data URL, read on the server. */
export async function garmentImageDataUrl(id: string): Promise<string> {
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("garments")
    .select("image_key, image_url")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  const { storedDataUrl } = await import("./storage.server");
  const dataUrl = data ? await storedDataUrl(data.image_key, data.image_url ?? null) : null;
  if (!dataUrl) throw new Error("Couldn't read this piece's photo");
  return dataUrl;
}

export async function deleteGarment(id: string) {
  return deleteGarmentRow(id);
}

/** Re-stores a piece's image without touching its metadata. */
export async function swapGarmentImage(id: string, imageDataUrl: string) {
  const closetId = await requireClosetId();
  const previous = await garmentKeys(id, closetId);
  const stored = await storeImageWithThumb("garments", imageDataUrl);
  const { data, error } = await getAdmin()
    .from("garments")
    .update({ image_key: stored.key, thumb_key: stored.thumbKey, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("closet_id", closetId)
    .select("*")
    .single();
  if (error || !data) fail(error?.message, "Could not update this image");
  await removeReplaced(previous, data);
  return toGarment(data);
}

async function deleteGarmentRow(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("garments")
    .select("image_key, thumb_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  const { error } = await admin.from("garments").delete().eq("id", id).eq("closet_id", closetId);
  if (error) fail(error.message, "Could not remove this piece");
  await removeObjects(data?.image_key, data?.thumb_key);
  return { id };
}

/* -------------------------- body photos --------------------------- */

export async function addBodyPhoto(input: {
  /** One of SHOT_LABELS for a pose or close-up; anything else (null, "Rate my outfit") is a full-body shot. */
  label?: string | null | undefined;
  imageDataUrl: string;
}) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const label = input.label ?? null;

  const { data: existing } = await admin.from("body_photos").select("label, is_primary").eq("closet_id", closetId);
  const rows = existing ?? [];
  // Close-ups and poses are kept apart from the full-body shots, so adding detail
  // never costs a main photo. The owner is exempt for testing.
  const full = !isExtraShot(label);
  const used = rows.filter((row) => !isExtraShot(row.label) === full).length;
  const cap = full ? MAX_FULL_SHOTS : MAX_EXTRA_SHOTS;
  if (used >= cap) {
    const { viewerIsAdmin } = await import("./admin.server");
    if (!(await viewerIsAdmin())) {
      throw new Error(
        full
          ? `You can keep ${MAX_FULL_SHOTS} full-body shots. Delete one to add another.`
          : `You can keep ${MAX_EXTRA_SHOTS} poses and close-ups. Delete one to add another.`,
      );
    }
  }
  const stored = await storeImageWithThumb("body", input.imageDataUrl);

  const { data, error } = await admin
    .from("body_photos")
    .insert({
      closet_id: closetId,
      label,
      image_key: stored.key,
      thumb_key: stored.thumbKey,
      // A close-up is never the default: drapes and the colouring read start from it.
      is_primary: !rows.some((row) => row.is_primary) && !isCloseUp(label),
    })
    .select("*")
    .single();
  if (error || !data) fail(error?.message, "Could not save this photo");
  return toBodyPhoto(data);
}

export async function setPrimaryBodyPhoto(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: photo } = await admin.from("body_photos").select("label").eq("id", id).eq("closet_id", closetId).maybeSingle();
  if (isCloseUp(photo?.label)) throw new Error("A close-up can't be your default shot. Pick a full-body one.");
  await admin.from("body_photos").update({ is_primary: false }).eq("closet_id", closetId);
  const { error } = await admin
    .from("body_photos")
    .update({ is_primary: true, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("closet_id", closetId);
  if (error) fail(error.message, "Could not update this photo");
  return { id };
}

export async function deleteBodyPhoto(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("body_photos")
    .select("image_key, thumb_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  // Renders made from this photo show the same body, so they go with it.
  const { data: renders } = await admin
    .from("tryon_jobs")
    .select("result_key, thumb_key, detail_key")
    .eq("body_photo_id", id)
    .eq("closet_id", closetId);
  const { error: rendersError } = await admin
    .from("tryon_jobs")
    .delete()
    .eq("body_photo_id", id)
    .eq("closet_id", closetId);
  if (rendersError) fail(rendersError.message, "Could not remove the try-ons made from this photo");
  const { error } = await admin.from("body_photos").delete().eq("id", id).eq("closet_id", closetId);
  if (error) fail(error.message, "Could not remove this photo");
  await removeObjects(
    data?.image_key,
    data?.thumb_key,
    ...(renders ?? []).flatMap((row) => [row.result_key, row.thumb_key, row.detail_key]),
  );
  return { id };
}

/* ----------------------------- outfits ----------------------------- */

export async function createOutfit(input: {
  name: string;
  notes?: string | null | undefined;
  garmentIds: string[];
}) {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const garmentIds = Array.from(new Set(input.garmentIds));
  if (garmentIds.length) {
    const { data: owned, error: ownedError } = await admin
      .from("garments")
      .select("id")
      .eq("closet_id", closetId)
      .in("id", garmentIds);
    if (ownedError) fail(ownedError.message, "Could not verify these pieces");
    if ((owned?.length ?? 0) !== garmentIds.length) {
      fail("garment ownership mismatch", "One of those pieces is not in your closet");
    }
  }

  const { data: outfit, error } = await admin
    .from("outfits")
    .insert({ closet_id: closetId, name: input.name.trim(), notes: input.notes?.trim() || null })
    .select("*")
    .single();
  if (error || !outfit) fail(error?.message, "Could not save this look");

  if (garmentIds.length) {
    const { error: piecesError } = await admin.from("outfit_pieces").insert(
      garmentIds.map((garmentId, index) => ({
        outfit_id: outfit.id,
        garment_id: garmentId,
        position: index,
      })),
    );
    if (piecesError) fail(piecesError.message, "Could not attach pieces to this look");
  }
  return { id: outfit.id };
}

export async function deleteOutfit(id: string) {
  const closetId = await requireClosetId();
  const { error } = await getAdmin().from("outfits").delete().eq("id", id).eq("closet_id", closetId);
  if (error) fail(error.message, "Could not remove this look");
  return { id };
}

/* ------------------------- fitting room state ------------------------- */

export type FittingRoomState = {
  photoId: string | null;
  topId: string | null;
  bottomId: string | null;
  /** Jacket or coat worn over the top. */
  outerId: string | null;
  accessoryIds: string[];
};

const EMPTY_FITTING_ROOM: FittingRoomState = {
  photoId: null,
  topId: null,
  bottomId: null,
  outerId: null,
  accessoryIds: [],
};

/** The staged look for the current closet, so it follows the account. */
export async function loadFittingRoom(): Promise<FittingRoomState> {
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("fitting_room_state")
    .select("photo_id, top_id, bottom_id, outer_id, accessory_ids")
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!data) return EMPTY_FITTING_ROOM;
  return {
    photoId: data.photo_id ?? null,
    topId: data.top_id ?? null,
    bottomId: data.bottom_id ?? null,
    outerId: data.outer_id ?? null,
    accessoryIds: data.accessory_ids ?? [],
  };
}

export async function saveFittingRoom(input: FittingRoomState): Promise<FittingRoomState> {
  const closetId = await requireClosetId();
  const { error } = await getAdmin().from("fitting_room_state").upsert(
    {
      closet_id: closetId,
      photo_id: input.photoId,
      top_id: input.topId,
      bottom_id: input.bottomId,
      outer_id: input.outerId,
      accessory_ids: input.accessoryIds,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "closet_id" },
  );
  if (error) fail(error.message, "Could not save your picks");
  return input;
}
