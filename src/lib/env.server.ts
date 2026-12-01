/**
 * Neon connection details for server code. Vite inlines `import.meta.env` at
 * build time, so the `VITE_*` names work as a fallback where only those exist.
 */
export function dataApiUrl(): string | undefined {
  return process.env["NEON_DATA_API_URL"] || import.meta.env["VITE_NEON_DATA_API_URL"] || undefined;
}

export function authJwksUrl(): string | undefined {
  return process.env["NEON_AUTH_JWKS_URL"] || undefined;
}

/** The owner connection. Server-only; it bypasses row-level security. */
export function databaseUrl(): string | undefined {
  return process.env["DATABASE_URL"] || undefined;
}
