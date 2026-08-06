/**
 * Supabase connection details for server code.
 *
 * Hosts differ in which names they inject: Lovable sets the bare `SUPABASE_*`
 * variables, while a self-hosted deploy (Vercel) often only has the `VITE_*`
 * ones. Vite inlines `import.meta.env` at build time, so reading both keeps
 * the server working either way.
 */
export function supabaseUrl(): string | undefined {
  return process.env["SUPABASE_URL"] || import.meta.env["VITE_SUPABASE_URL"] || undefined;
}

export function supabasePublishableKey(): string | undefined {
  return (
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    undefined
  );
}
