import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { supabasePublishableKey, supabaseUrl } from "./env.server";
import { resolveImage } from "./storage.server";
import type { Database } from "@/integrations/supabase/types";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

function makeSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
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

/** Turns sharing on or off for one of the viewer's own looks. */
export async function setLookShared(outfitId: string, shared: boolean) {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const { data: existing, error: readError } = await admin
    .from("outfits")
    .select("id, share_slug")
    .eq("id", outfitId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!existing) throw new Error("That look is not on your rail");

  if (!shared) {
    const { error } = await admin
      .from("outfits")
      .update({ share_slug: null, shared_at: null })
      .eq("id", outfitId)
      .eq("closet_id", closetId);
    if (error) throw new Error(error.message);
    return { shared: false, slug: null as string | null };
  }

  const slug = existing.share_slug ?? makeSlug();
  const { error } = await admin
    .from("outfits")
    .update({ share_slug: slug, shared_at: new Date().toISOString() })
    .eq("id", outfitId)
    .eq("closet_id", closetId);
  if (error) throw new Error(error.message);
  return { shared: true, slug };
}

export type SharedPiece = {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  colour: string | null;
  imageSrc: string | null;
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
    image_url: string | null;
    source_url: string | null;
    retailer: string | null;
  }>;
};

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
    look.hero ? resolveImage(look.hero.result_key, look.hero.result_url) : Promise.resolve(null),
    Promise.all(
      look.pieces.map(async (piece) => ({
        id: piece.id,
        name: piece.name,
        brand: piece.brand,
        category: piece.category,
        colour: piece.colour,
        imageSrc: await resolveImage(piece.image_key, piece.image_url),
        shopUrl: safeUrl(piece.source_url),
        retailer: piece.retailer,
      })),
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
