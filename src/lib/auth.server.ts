import { createClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";

import { supabasePublishableKey, supabaseUrl } from "./env.server";

export type Viewer = { userId: string; email: string | null } | null;

/**
 * Reads the optional Supabase bearer token from the current request.
 * Signed-out visitors simply get `null` — the closet cookie still works.
 */
export async function getViewer(): Promise<Viewer> {
  const request = getRequest();
  const header = request?.headers?.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.split(".").length !== 3) return null;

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
  return { userId: sub, email: (data.claims["email"] as string | undefined) ?? null };
}

export async function requireViewer(): Promise<NonNullable<Viewer>> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Please sign in to continue");
  return viewer;
}
