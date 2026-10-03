import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { supabasePublishableKey, supabaseUrl } from "./env.server";
import { resolveImage } from "./storage.server";
import type { Database } from "@/integrations/supabase/types";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

function makeSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

/**
 * Client for public share pages. Visitors carry no session and some deploys
 * have no service-role key, so it uses the publishable key and reads only
 * through the get_shared_look() function, which returns one shared look.
 */
function publicReader(): SupabaseClient<Database> {
  const url = supabaseUrl();
  const key = supabasePublishableKey();
  if (!url || !key) throw new Error("Public sharing is not configured on this deployment");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export type ShareOptions = {
  /** Render shown on the public page; null shares the pieces only. */
  heroJobId?: string | null;
  /** Show the owner's name and avatar ("Styled by"). Off unless chosen. */
  showOwner?: boolean;
};

/** Turns sharing on or off for one of the viewer's own looks. */
export async function setLookShared(outfitId: string, shared: boolean, options: ShareOptions = {}) {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const { data: existing, error: readError } = await admin
    .from("outfits")
    .select("id, share_slug")
    .eq("id", outfitId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!existing) throw new Error("That look is not in your wardrobe");

  if (!shared) {
    const { error } = await admin
      .from("outfits")
      .update({ share_slug: null, shared_at: null, hero_job_id: null, show_owner: false })
      .eq("id", outfitId)
      .eq("closet_id", closetId);
    if (error) throw new Error(error.message);
    return { shared: false, slug: null as string | null };
  }

  // A render only goes public when it is the owner's own finished try-on.
  let heroJobId: string | null = null;
  if (options.heroJobId) {
    const { data: job } = await admin
      .from("tryon_jobs")
      .select("id")
      .eq("id", options.heroJobId)
      .eq("closet_id", closetId)
      .eq("status", "succeeded")
      .maybeSingle();
    if (!job) throw new Error("That try-on can't be shared");
    heroJobId = job.id;
  }

  const slug = existing.share_slug ?? makeSlug();
  const { error } = await admin
    .from("outfits")
    .update({
      share_slug: slug,
      shared_at: new Date().toISOString(),
      hero_job_id: heroJobId,
      show_owner: options.showOwner ?? false,
    })
    .eq("id", outfitId)
    .eq("closet_id", closetId);
  if (error) throw new Error(error.message);
  return { shared: true, slug };
}

/**
 * Shares a Fitting Room result: files its pieces as a Look (reusing one with
 * exactly the same pieces), pins this render as the Look's hero when the owner
 * chose to include it, and turns sharing on. One link format and one preview card for looks and try-ons.
 */
export async function shareTryOnJob(
  jobId: string,
  choice: { includeRender: boolean; showOwner: boolean },
): Promise<{ slug: string; name: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("id, status, garment_id, garment_ids")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job || job.status !== "succeeded") throw new Error("Only finished try-ons can be shared");
  const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
  if (!ids.length) throw new Error("This try-on has no pieces left to share");
  const key = [...new Set(ids)].sort().join("+");

  const { data: looks } = await admin
    .from("outfits")
    .select("id, name, outfit_pieces(garment_id)")
    .eq("closet_id", closetId);
  let look = (looks ?? []).find(
    (row) => row.outfit_pieces.map((piece) => piece.garment_id).sort().join("+") === key,
  );
  if (!look) {
    const { data: names } = await admin.from("garments").select("id, name").in("id", ids);
    const byId = new Map((names ?? []).map((row) => [row.id, row.name]));
    const name = ids.map((id) => byId.get(id)).filter(Boolean).slice(0, 3).join(" + ") || "Fitting room look";
    const { createOutfit } = await import("./wardrobe.server");
    const created = await createOutfit({ name, notes: "Shared from the fitting room", garmentIds: ids });
    look = { id: created.id, name, outfit_pieces: [] };
  }

  const { slug } = await setLookShared(look.id, true, {
    heroJobId: choice.includeRender ? job.id : null,
    showOwner: choice.showOwner,
  });
  return { slug: slug!, name: look.name };
}

export type SharedPiece = {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  colour: string | null;
  imageSrc: string | null;
  /** Small copy for grid tiles; falls back to the full image. */
  thumbSrc: string | null;
  /** Shop link for pieces imported from a store. */
  shopUrl: string | null;
  retailer: string | null;
};

export type SharedLook = {
  slug: string;
  name: string;
  notes: string | null;
  sharedAt: string | null;
  owner: { name: string | null; avatarUrl: string | null };
  hero: string | null;
  pieces: SharedPiece[];
};

type RpcLook = {
  name: string;
  notes: string | null;
  sharedAt: string | null;
  owner: { display_name: string | null; avatar_url: string | null } | null;
  hero: { result_key: string | null; result_url: string | null } | null;
  pieces: Array<{
    id: string;
    name: string;
    brand: string | null;
    category: string;
    colour: string | null;
    image_key: string | null;
    thumb_key?: string | null;
    image_url: string | null;
    source_url: string | null;
    retailer: string | null;
  }>;
};

/**
 * Signs an image of a shared look for a visitor with no session. The normal
 * path (R2, or storage as the signed-in user) fails for anonymous visitors on
 * deploys without a service key, so fall back to the anon storage client - the
 * "wardrobe shared look images" policy lets it read exactly these objects.
 */
async function publicImage(key: string | null, url: string | null): Promise<string | null> {
  const resolved = await resolveImage(key, url);
  if (resolved || !key) return resolved;
  try {
    const { data } = await publicReader().storage.from("wardrobe").createSignedUrl(key, 60 * 60 * 6);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

/** Only http(s) shop links are rendered - never javascript: or data: URLs. */
function safeUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Loads a shared look for any visitor. Returns null when the link is dead; throws when reading fails. */
export async function loadSharedLook(slug: string): Promise<SharedLook | null> {
  const { data, error } = await publicReader().rpc("get_shared_look", { p_slug: slug });
  if (error) throw new Error(`Couldn't load this look (${error.message})`);
  if (!data) return null;
  const look = data as unknown as RpcLook;

  const [hero, pieces] = await Promise.all([
    look.hero ? publicImage(look.hero.result_key, look.hero.result_url) : Promise.resolve(null),
    Promise.all(
      look.pieces.map(async (piece) => {
        const [imageSrc, thumbSrc] = await Promise.all([
          publicImage(piece.image_key, piece.image_url),
          piece.thumb_key ? publicImage(piece.thumb_key, null) : Promise.resolve(null),
        ]);
        return {
          id: piece.id,
          name: piece.name,
          brand: piece.brand,
          category: piece.category,
          colour: piece.colour,
          imageSrc,
          thumbSrc: thumbSrc ?? imageSrc,
          shopUrl: safeUrl(piece.source_url),
          retailer: piece.retailer,
        };
      }),
    ),
  ]);

  return {
    slug,
    name: look.name,
    notes: look.notes,
    sharedAt: look.sharedAt,
    owner: { name: look.owner?.display_name ?? null, avatarUrl: safeUrl(look.owner?.avatar_url ?? null) },
    hero,
    pieces,
  };
}
