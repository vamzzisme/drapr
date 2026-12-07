import { getAdmin } from "./db.server";
import { requireViewer } from "./auth.server";
import type { ImportHint } from "./import-garment.server";
import { isCloseUp } from "./body-shots";
import { resolveImage } from "./storage.server";
import { createTryOnJobForCloset, runTryOnJobForCloset } from "./tryon.server";

/* --------------------------- token helpers --------------------------- */

const PREFIX = "drapr_";

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashToken(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return toHex(digest);
}

function mintToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return PREFIX + toHex(bytes.buffer);
}

export type ExtensionToken = {
  id: string;
  label: string | null;
  createdAt: string;
  lastUsedAt: string | null;
};

export async function listExtensionTokens(): Promise<ExtensionToken[]> {
  const viewer = await requireViewer();
  const { data, error } = await getAdmin()
    .from("extension_tokens")
    .select("id, label, created_at, last_used_at")
    .eq("user_id", viewer.userId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
}

/** Issues a token. The raw value is returned once and never stored in the clear. */
export async function createExtensionToken(label?: string | null): Promise<{ token: string }> {
  const viewer = await requireViewer();
  const token = mintToken();
  const { error } = await getAdmin().from("extension_tokens").insert({
    user_id: viewer.userId,
    label: label?.trim() || "Browser extension",
    token_hash: await hashToken(token),
  });
  if (error) throw new Error(error.message);
  return { token };
}

export async function revokeExtensionToken(id: string): Promise<{ id: string }> {
  const viewer = await requireViewer();
  const { error } = await getAdmin()
    .from("extension_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", viewer.userId);
  if (error) throw new Error(error.message);
  return { id };
}

export type ExtensionCaller = { userId: string; closetId: string; tokenId: string };

/**
 * Resolves the bearer token on an extension request into its owner and closet.
 * ponytail: the extension sends its own token, not a Neon Auth JWT, so the
 * Data API (`getAdmin`) refuses it - broken on Vercel since before the Neon
 * move. Fix by signing the extension in with Neon Auth so it carries a JWT.
 */
export async function authenticateExtension(request: Request): Promise<ExtensionCaller | null> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const raw = header.slice(7).trim();
  if (!raw.startsWith(PREFIX)) return null;

  const admin = getAdmin();
  const { data: row } = await admin
    .from("extension_tokens")
    .select("id, user_id, revoked_at")
    .eq("token_hash", await hashToken(raw))
    .maybeSingle();
  if (!row || row.revoked_at) return null;

  const { data: closet } = await admin
    .from("closets")
    .select("id")
    .eq("user_id", row.user_id)
    .maybeSingle();
  if (!closet) return null;

  await admin
    .from("extension_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);

  return { userId: row.user_id, closetId: closet.id, tokenId: row.id };
}

/* ------------------------------ throttle ------------------------------ */

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 12;
const hits = new Map<string, number[]>();

export function throttle(key: string): void {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    throw new Error("You have hit the hourly drape limit. Try again a little later.");
  }
  recent.push(now);
  hits.set(key, recent);
}

/* -------------------------------- drape ------------------------------- */

export type ExtensionDrape = {
  jobId: string;
  garmentId: string;
  status: string;
  imageUrl: string | null;
  engine: string | null;
  engineDetail: string | null;
  garment: { name: string; brand: string | null; price: number | null; currency: string | null };
};

/**
 * The extension's one-shot flow: read the product page, file the piece as a
 * wishlist garment, then drape it on the wearer's primary photo.
 */
export async function drapeProductUrl(
  caller: ExtensionCaller,
  productUrl: string,
  hint?: ImportHint,
): Promise<ExtensionDrape> {
  const admin = getAdmin();

  const { data: photos } = await admin
    .from("body_photos")
    .select("id, label")
    .eq("closet_id", caller.closetId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(20);
  // Shop pieces need the whole body, never a close-up.
  const photo = (photos ?? []).find((row) => !isCloseUp(row.label));
  if (!photo) throw new Error("Add a body photo in Drapr first");

  const { importGarmentFromUrl } = await import("./import-garment.server");
  const imported = await importGarmentFromUrl(productUrl, hint);
  // The extension drapes immediately, so unlike the dialog it has nowhere to
  // park a piece that arrived without a photo.
  if (!imported.imageDataUrl) {
    throw new Error(imported.imageError ?? "No product image found on that page");
  }

  const { storeImageWithThumb } = await import("./wardrobe.server");
  const stored = await storeImageWithThumb("garments", imported.imageDataUrl);

  const { data: garment, error } = await admin
    .from("garments")
    .insert({
      closet_id: caller.closetId,
      name: imported.tags.name.slice(0, 120),
      brand: imported.tags.brand,
      category: imported.tags.category,
      colour: imported.tags.colour,
      season: imported.tags.season,
      occasion: imported.tags.occasion,
      fit_for: imported.tags.fitFor,
      notes: imported.tags.notes,
      image_key: stored.key,
      thumb_key: stored.thumbKey,
      source_url: imported.commerce.sourceUrl,
      retailer: imported.commerce.retailer,
      price: imported.commerce.price,
      currency: imported.commerce.currency,
      size: imported.commerce.size,
      last_priced_at: imported.commerce.price ? new Date().toISOString() : null,
      acquisition: "wishlist",
    })
    .select("id, name, brand, price, currency")
    .single();
  if (error || !garment) throw new Error(error?.message ?? "Could not file that piece");

  const job = await createTryOnJobForCloset(caller.closetId, {
    bodyPhotoId: photo.id,
    garmentIds: [garment.id],
  });
  const run = await runTryOnJobForCloset(caller.closetId, job.id);

  const { data: finished } = await admin
    .from("tryon_jobs")
    .select("status, result_key, result_url, engine, engine_detail, error_message")
    .eq("id", job.id)
    .maybeSingle();

  if (finished?.status !== "succeeded") {
    throw new Error(finished?.error_message ?? "The drape did not finish");
  }

  return {
    jobId: job.id,
    garmentId: garment.id,
    status: run.status,
    imageUrl: await resolveImage(finished.result_key, finished.result_url ?? null),
    engine: finished.engine,
    engineDetail: finished.engine_detail,
    garment: {
      name: garment.name,
      brand: garment.brand,
      price: garment.price,
      currency: garment.currency,
    },
  };
}

/** Keeps a drape (and its piece) in the wardrobe rather than leaving it as a scratch render. */
export async function saveExtensionDrape(
  caller: ExtensionCaller,
  jobId: string,
): Promise<{ id: string }> {
  const admin = getAdmin();
  const { error } = await admin
    .from("tryon_jobs")
    .update({ is_saved: true })
    .eq("id", jobId)
    .eq("closet_id", caller.closetId);
  if (error) throw new Error(error.message);
  return { id: jobId };
}
