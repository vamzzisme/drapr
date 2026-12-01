import { createClient } from "@neon/neon-js/supabase";

import type { Database } from "@/integrations/supabase/types";

/**
 * Browser client for Neon (Managed Better Auth + Data API). The Supabase-style
 * adapter keeps the `auth.signInWithPassword` / `onAuthStateChange` call shapes
 * the app was written against. Database reads go through server functions.
 */
function create() {
  const authUrl = import.meta.env["VITE_NEON_AUTH_URL"];
  const dataApiUrl = import.meta.env["VITE_NEON_DATA_API_URL"];
  if (!authUrl || !dataApiUrl) {
    throw new Error("Missing VITE_NEON_AUTH_URL or VITE_NEON_DATA_API_URL");
  }
  return createClient<Database>({ auth: { url: authUrl }, dataApi: { url: dataApiUrl } });
}

let instance: ReturnType<typeof create> | undefined;

/** Created on first use, so importing this module never throws during SSR. */
export const backend = new Proxy({} as ReturnType<typeof create>, {
  get(_, prop, receiver) {
    instance ??= create();
    return Reflect.get(instance, prop, receiver);
  },
});
