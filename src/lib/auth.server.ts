import { createClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";

import { supabasePublishableKey, supabaseUrl } from "./env.server";

export type Viewer = { userId: string; email: string | null } | null;

/**
 * Reads the optional Supabase bearer token from the current request.
 * Signed-out visitors simply get `null` - the closet cookie still works.
 */
/**
 * Verified tokens, kept until they expire, so a page that makes several server
 * calls verifies its token once instead of on every call.
 * ponytail: per-instance memory; a shared cache only if instances multiply.
 */
const verified = new Map<string, { viewer: NonNullable<Viewer>; expiresAt: number }>();

/** The token's own expiry (seconds since epoch) - read only after Supabase verified it. */
function expiryOf(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as {
      exp?: number;
    };
    return (payload.exp ?? 0) * 1000;
  } catch {
    return 0;
  }
}

export async function getViewer(): Promise<Viewer> {
  const request = getRequest();
  const header = request?.headers?.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.split(".").length !== 3) return null;

  const cached = verified.get(token);
  if (cached && cached.expiresAt > Date.now()) return cached.viewer;

  const url = supabaseUrl();
  const key = supabasePublishableKey();
  if (!url || !key) return null;

  const client = createClient(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  const viewer = { userId: sub, email: (data.claims["email"] as string | undefined) ?? null };
  // Stop trusting the cache a minute before the token itself expires.
  const expiresAt = expiryOf(token) - 60_000;
  if (expiresAt > Date.now()) {
    if (verified.size > 1000) verified.clear();
    verified.set(token, { viewer, expiresAt });
  }
  return viewer;
}

export async function requireViewer(): Promise<NonNullable<Viewer>> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Please sign in to continue");
  return viewer;
}
