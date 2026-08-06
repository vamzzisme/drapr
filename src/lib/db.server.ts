import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

let cached: SupabaseClient<Database> | undefined;

/**
 * Service-role client. Every table in this app is locked to service_role only,
 * so all reads and writes flow through server functions that scope by closet id.
 */
export function getAdmin(): SupabaseClient<Database> {
  if (cached) return cached;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Backend credentials are not configured");
  cached = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
