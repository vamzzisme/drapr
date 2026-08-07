import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { supabaseUrl } from "./env.server";
import { resolveImage } from "./storage.server";
import type { Database } from "@/integrations/supabase/types";

type GarmentRow = Database["public"]["Tables"]["garments"]["Row"];

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

function makeSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

/**
 * Read-only client for public share pages. Visitors carry no session, so this
 * must be the service key — the share page is the only place it fans out, and
 * it only ever reads a look that the owner explicitly marked as shared.
 */
function publicReader(): SupabaseClient<Database> {
  const url = supabaseUrl();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Public sharing is not configured on this deployment");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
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

export type SharedLook = {
  name: string;
  notes: string | null;
  sharedAt: string | null;
  stylist: string | null;
  hero: string | null;
  pieces: Array<{ id: string; name: string; brand: string | null; category: string; colour: string | null; imageSrc: string | null }>;
};

/** Loads a shared look for any visitor. Returns null when the link is dead. */
export async function loadSharedLook(slug: string): Promise<SharedLook | null> {
  const reader = publicReader();

  const { data } = await reader
    .from("outfits")
    .select("id, name, notes, shared_at, closet_id, outfit_pieces(position, garments(*))")
    .eq("share_slug", slug)
    .maybeSingle();
  if (!data) return null;

  const rows = (data as unknown as {
    outfit_pieces: Array<{ position: number; garments: GarmentRow | null }>;
  }).outfit_pieces;

  const ordered = [...(rows ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((piece) => piece.garments)
    .filter((garment): garment is GarmentRow => Boolean(garment));

  const pieces = await Promise.all(
    ordered.map(async (garment) => ({
      id: garment.id,
      name: garment.name,
      brand: garment.brand,
      category: garment.category as string,
      colour: garment.colour,
      imageSrc: await resolveImage(garment.image_key, garment.image_url),
    })),
  );

  // The hero is a render of this exact set of pieces when one exists.
  const key = ordered.map((piece) => piece.id).sort().join("+");
  const { data: jobs } = await reader
    .from("tryon_jobs")
    .select("garment_ids, result_key, result_url, created_at")
    .eq("closet_id", data.closet_id)
    .eq("status", "succeeded")
    .order("created_at", { ascending: false })
    .limit(60);

  const match = (jobs ?? []).find(
    (job) => (job.garment_ids ?? []).slice().sort().join("+") === key,
  );
  const hero = match ? await resolveImage(match.result_key, match.result_url) : null;

  return {
    name: data.name,
    notes: data.notes,
    sharedAt: data.shared_at,
    stylist: null,
    hero,
    pieces,
  };
}
