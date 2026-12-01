import { neon } from "@neondatabase/serverless";
import { PostgrestClient } from "@supabase/postgrest-js";
import { getRequest } from "@tanstack/react-start/server";

import type { Database } from "@/integrations/supabase/types";
import { dataApiUrl, databaseUrl } from "./env.server";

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
 * Database client for server functions: Neon's Data API, acting as the
 * signed-in person with their own token, so row-level security scopes every
 * query to their closets on top of the closet scoping in the code.
 */
export function getAdmin() {
  const url = dataApiUrl();
  if (!url) throw new Error("Backend credentials are not configured (missing NEON_DATA_API_URL)");
  const token = bearerToken();
  if (!token) throw new Error("Please sign in to continue");
  return new PostgrestClient<Database>(url, { headers: { Authorization: `Bearer ${token}` } });
}

/**
 * Direct SQL as the database owner, for the few jobs that act for nobody in
 * particular: the daily retention purge, the browser extension's token API,
 * shared-look pages and the owner board. Never pass it user-built SQL;
 * use the tagged template so values stay parameters.
 */
export function ownerSql() {
  const url = databaseUrl();
  if (!url) throw new Error("Backend credentials are not configured (missing DATABASE_URL)");
  return neon(url);
}
