import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";

import type { Database } from "@/integrations/supabase/types";
import { supabasePublishableKey, supabaseUrl } from "./env.server";

let cached: SupabaseClient<Database> | undefined;

function bearerToken(): string | null {
  try {
    const header = getRequest()?.headers?.get("authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice(7).trim();
    return token.split(".").length === 3 ? token : null;
  } catch {
    return null;
  }
}

/**
 * Database client for server functions.
 *
 * Preferred: the service-role client (Lovable-hosted, where the key is injected).
 * Fallback: when no service-role key exists - e.g. a Vercel deploy, where the
 * key is not available - act as the signed-in user with the request's bearer
 * token. Owner-scoped RLS then does the same job the closet scoping does.
 */
export function getAdmin(): SupabaseClient<Database> {
  const url = supabaseUrl();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url) throw new Error("Backend credentials are not configured (missing SUPABASE_URL)");

  if (key) {
    if (cached) return cached;
    cached = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return cached;
  }

  const publishable = supabasePublishableKey();
  const token = bearerToken();
  if (!publishable)
    throw new Error("Backend credentials are not configured (missing SUPABASE_PUBLISHABLE_KEY)");
  if (!token) throw new Error("Please sign in to continue");

  return createClient<Database>(url, publishable, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", publishable);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      },
    },
  });
}
