# Move Drapr from Lovable Cloud (Supabase) to Neon

_Drafted 2026-12-01. Status: built on branch `neon-move`, tested on its Vercel preview against the Neon `dev` branch; production not switched._

## Where it stands (2026-12-01)

- Neon project `drapr` (`long-credit-12738420`), `aws-ap-southeast-1`. `main` holds the schema only (for the cutover); `dev` holds a copy of the 2026-12-01 backup: 10 users (original ids kept, Google links imported), 420 closets, 69 pieces. Two closets of already-deleted accounts were left out.
- Verified on the preview, signed in with Google: wardrobe (41 images from R2), Settings read and write, Style notes, a try-on (job row and R2 result), a shared-look page signed out.
- Vercel Preview env for `neon-move` only: `DATABASE_URL`, `NEON_DATA_API_URL`, `NEON_AUTH_JWKS_URL` (sensitive), `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL` (config). Neon Auth trusted domains on `dev`: `http://localhost:8080`, the `neon-move` preview URL.

## Left before the switch

1. Copy legacy files to R2: of 378 objects in Lovable storage, 342 are in R2 and 36 are not (34 still referenced: 26 in the owner's closet, which the old code copies when the owner opens them on production; 4 of one other account, to be downloaded from Lovable's storage browser into `.migration/legacy/`). Re-check with `bun --env-file=.env.local .migration/r2check.ts .migration/legacy-keys.txt .migration/missing.txt`.
2. Done: own Google OAuth client on `main`; `https://drapr.vercel.app` trusted on `main`. Google brand verification pending (Search Console tag is live; Neon's redirect domain may block it).
3. Optional: custom SMTP. Password reset uses emailed codes, which work on Neon's shared sender.

Migration working files (backup, data dumps, Google secret) live in `drapr/.migration/`, which git ignores. Delete it after the switch.
4. Cutover: fresh backup, `neon/convert-schema.ts` is only needed if the schema changed; load users + data into `main` (same steps as `dev`), Production env vars, trust `drapr.vercel.app`, deploy.

## Found while testing (not caused by the move)

- Lovable AI returns 403 for every render; since September every try-on in the backup came from the free engine. This is the main cause of the poor draping (see ROADMAP item 7).
- A render on the free engine can outlive Vercel's 300 s function limit; the job then stays `running` forever.
- The browser extension's API and the old `SUPABASE_SERVICE_ROLE_KEY` paths never worked on Vercel; the extension needs Neon Auth sign-in (comment in `src/lib/extension.server.ts`).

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

## Every schema change

1. Apply the SQL file to `dev`, then `main` (psql with the branch's `DATABASE_URL`).
2. Refresh the Data API cache on each branch: `neon data-api refresh-schema --database neondb --branch <name>`. Without this the app reports new columns as missing.
3. Check one real request reads the new column before pushing code that writes it.
