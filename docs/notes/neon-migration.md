# Move Drapr from Lovable Cloud (Supabase) to Neon

_Drafted 2026-12-01. Status: plan, waiting on the prerequisites below._

## What moves, and how

| Today (Lovable Cloud) | On Neon | Code change |
|---|---|---|
| Postgres, 17 tables, 3 RPCs | Lakebase Postgres, region `aws-ap-southeast-1` (Singapore, nearest to India) | Schema replayed from `supabase/migrations` with the edits below |
| `supabase-js` `.from()` queries, all in `src/lib/*.server.ts` (~160 calls, incl. embeds like `outfit_pieces(garments(*))`) | Neon Data API (PostgREST-compatible) | None: `@neon/neon-js/supabase` keeps the `.from()` call shapes |
| Supabase Auth: email/password + Google (Lovable-managed) | Managed Better Auth, our own Google OAuth client named "Drapr" | Swap the client in `src/integrations/supabase/client.ts`; `auth.getClaims` in `src/lib/auth.server.ts` becomes JWT check against Neon's JWKS |
| RLS with `auth.uid()` (51 policies) | Same RLS with `auth.user_id()`; `user_id` columns become `text` | Migration edit |
| Supabase Storage (legacy, 22 policies) | R2 only (already live in production) | Copy any legacy objects to R2, drop the Supabase Storage path in `src/lib/storage.server.ts` |
| No service-role key in production; `getAdmin()` acts as the signed-in user | Same model: every query carries the user's JWT | None |

Files stay on R2. Vercel stays the host. Lovable stays for code sync, but its Cloud panel will no longer show the live database.

## Known costs

- **Password accounts can't move.** Supabase and Better Auth hash passwords differently (Neon's guide says so). Those people sign up again with the same email; their closet is reattached by email on first sign-in. Google accounts just sign in again.
- **User ids change** (Supabase uuid to Better Auth text id). We export `auth.users` id and email only (no hashes) and reattach closets by email.
- The Google screen will say "Drapr" with our own OAuth client. The sign-in redirect still runs through Neon's auth host; putting it on drapr's own domain would need self-hosted Better Auth (not planned).

## Prerequisites (Vamshi)

1. **A database export from Lovable Cloud**: a Postgres connection string, or a `pg_dump` of the `public` schema plus `auth.users (id, email)`. Unverified whether Lovable Cloud offers either; check Cloud settings or ask Lovable support.
2. **A Google OAuth client** in Google Cloud: consent screen app name "Drapr", logo, `drapr.vercel.app` as the app domain. The redirect URI comes from step 1 of the build.

## Build order

1. Create the Neon project (Neon CLI is signed in), enable Auth and Data API in `neon.ts`, protect the `main` branch, set history retention for point-in-time restore.
2. One consolidated schema migration for Neon: `auth.uid()` to `auth.user_id()`, uuid user columns to text, drop `auth.users` foreign keys and storage policies, grants for `authenticated` and `anonymous` (shared looks), port the 3 RPCs.
3. Code on a git branch against a Neon `dev` branch: client swap, server JWT check, env vars, closet reattach by email, storage cleanup. Unit tests, typecheck.
4. Load a copy of production data into a Neon branch, run `vxmz-brain/projects/drapr/VERIFY.md` on a Vercel preview pointed at it.
5. Cutover: short write freeze, final data copy, swap production env vars, deploy. Lovable Cloud is left untouched for 30 days as the rollback (swap the env vars back).
