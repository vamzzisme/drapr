# Drapr — Troubleshooting

Symptom → likely cause → where to look. Ordered by how often it bites.

---

## Google sign-in fails on Vercel (404 "Off the rail")

Lovable's managed Google OAuth broker (`oauth.lovable.app`) only accepts origins hosted on `*.lovable.app` or a custom domain added inside Lovable. When you deploy to Vercel, the app detects the non-Lovable host and switches to **direct Supabase Google sign-in**. That path requires your own Google OAuth client.

### What to configure

1. **Create a Google OAuth 2.0 client**
   - Go to [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
   - Click **Create credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Name it (e.g., `Drapr Vercel`).

2. **Add the backend callback as Google's authorized redirect URI**

   Google must return to the authentication backend first. Copy the exact URI shown in
   Google's `redirect_uri_mismatch` message. It has this shape:

   ```text
   https://<your-backend-project-ref>.supabase.co/auth/v1/callback
   ```

   In Google Cloud Console, open your Web OAuth client and paste that value under
   **Authorized redirect URIs**. The screenshot error is showing this exact missing value.

   > Do **not** put `https://<your-vercel-domain>/auth` in Google's redirect URI field.
   > That is the app's final return URL, not Google's OAuth callback.

3. **Allow the Vercel app return URL in backend Auth settings**
   - Open the project in Lovable → **Cloud → Users → Authentication Settings → URL Configuration**.
   - Add `https://<your-vercel-domain>/auth` under **Redirect URLs**.
   - Add the production domain and any preview domains you actually test separately.
   - This lets the backend send the completed session back to Drapr after Google returns.

4. **Paste the Google client credentials**
   - Copy the **Client ID** and **Client Secret** from the Google Cloud Console.
   - Paste them into the Google provider section in **Lovable Cloud Auth settings**.
   - Save. The change is usually live within a few seconds.

5. **Verify in the deployed app**
   - Visit `https://<your-vercel-domain>/auth`.
   - Click **Continue with Google**.
   - After the Google consent screen, you should land back on `/auth` and then be forwarded to `/wardrobe`.

If Google still shows `redirect_uri_mismatch`, compare the `redirect_uri=` in **Request
details** character-for-character with the URI in Google Cloud Console. Scheme, host, path,
and trailing slash must match exactly.

### Environment variables to set in Vercel

Vercel builds do **not** inherit the Lovable `.env`. Add these in the Vercel dashboard:

1. Open your project at [vercel.com/dashboard](https://vercel.com/dashboard).
2. Click the **Settings** tab at the top.
3. In the left sidebar, click **Environment Variables**.
4. Add each variable below. For every variable, tick **Production**, **Preview** and **Development**, then click **Save**.
5. After all variables are saved, go to **Deployments** → click the latest deployment → **Redeploy** → choose **Use existing Build Cache: No** so Vite picks up the new values.

| Variable | Value | Where to copy it from |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Lovable → **Cloud → Settings** (API URL). Same value as the local `.env`. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Lovable → **Cloud → Settings** (publishable/anon key). Safe to expose in the browser. |
| `VITE_SUPABASE_PROJECT_ID` | the project ref, e.g. `abcd1234efgh` | The subdomain of the Supabase URL above. |
| `SUPABASE_URL` | same as `VITE_SUPABASE_URL` | Server-side copy, used by server functions during SSR. |
| `SUPABASE_PUBLISHABLE_KEY` | same as `VITE_SUPABASE_PUBLISHABLE_KEY` | Server-side copy. |
| `SUPABASE_PROJECT_ID` | same as `VITE_SUPABASE_PROJECT_ID` | Server-side copy. |
| `CLOSET_COOKIE_SECRET` | any long random string (`openssl rand -hex 32`) | Signs the anonymous-closet cookie. Must stay **identical** across deploys or existing anonymous wardrobes stop resolving. |

Optional, only if you use those engines:

| Variable | Purpose |
| --- | --- |
| `LOVABLE_API_KEY` | Lovable AI gateway (auto-tagging + generative try-on). Only injected on Lovable hosting. Outside it, auto-tagging falls back to the OpenAI key saved in **Settings** (or an `OPENAI_API_KEY` env var), and try-on falls back to the mock engine. |
| `HUGGINGFACE_API_KEY` | Hugging Face Spaces try-on engine. |

Never add `SUPABASE_SERVICE_ROLE_KEY` or any secret with a `VITE_` prefix — `VITE_*`
values are shipped to the browser.

### Why data appears empty on Vercel

On Lovable hosting the server uses the admin (service-role) key. That key is not available
outside Lovable, so on Vercel the server functions fall back to acting **as the signed-in
user** with their access token and rely on row-level security. Two consequences:

- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` should be set in Vercel. If they are
  missing, the server now falls back to the build-time `VITE_SUPABASE_*` values, but
  setting both pairs is still the reliable configuration.
- Anonymous (signed-out) closets do not work on Vercel — sign in first, then your wardrobe,
  looks, profile and try-on results load normally.

**Google OAuth values are not environment variables.** The Google **Client ID** and
**Client Secret** are pasted into Lovable → **Cloud → Users → Authentication Settings →
Google**, not into Vercel. The only Google-related thing you configure outside Lovable is
the backend callback URI in Google Cloud Console (step 2 above). The Vercel `/auth` URL
belongs only in the backend redirect allow-list (step 3).

---


### The try-on result looks like the garment was pasted on as a flat rectangle
The generative engine failed and the chain fell through to **Studio Mock**.

Most common cause outside Lovable hosting: there is no `LOVABLE_API_KEY`, so the generative
engine is simply unavailable. Fix: go to **Settings → Gemini key**, paste a free Google AI
Studio key (https://aistudio.google.com/apikey) and select **Gemini — your key** as the
engine. It runs the same `gemini-2.5-flash-image` model Lovable AI used, on your own quota,
and also powers auto-tagging.

Check `tryon_jobs.engine`, `attempted_engines` and `error_message` for that row.
Common causes: AI gateway `429` (rate limited) or `402` (credits exhausted), Hugging Face
Space cold/offline, invalid BYO OpenAI key. Fix the engine, then re-run — results are
immutable, so you get a new job rather than an updated one.
Owner: `src/lib/tryon/providers.server.ts`.

### An image suddenly shows broken / 403
Storage URLs are **signed for 6 hours**. Old tabs and old screenshots expire. Reload the
page to mint fresh signed URLs. Rows store keys, not URLs, by design.
Owner: `src/lib/storage.server.ts` (`signedUrl`, `resolveImage`).

### "My wardrobe disappeared after signing in"
The device cookie closet is only claimed when its `user_id IS NULL`. If that closet was
already claimed by another account, a fresh closet is created instead (anti-theft).
Check `closets.user_id` for the cookie closet id.
Owner: `src/lib/closet.server.ts`.

### A server function returns 500 with "Invalid server function ID"
Something called `/_serverFn/...` over raw HTTP with a hand-built URL. Server functions
use TanStack's serialized RPC protocol — always call the imported function (or
`useServerFn`), never `fetch` the endpoint.

### Build fails mentioning a `*.server` import
A route or component imported a server-only module, directly or through a shared helper.
Route/component code may only import `src/lib/wardrobe.functions.ts`.

### `process.env.X is undefined`
It was read at module scope. Move the read **inside** the `.handler()`.

### "AI tagging is not configured" / auto-tag errors
Outside Lovable hosting there is no `LOVABLE_API_KEY`. Add your own OpenAI key under
**Settings → AI engine** and auto-tagging uses `gpt-4o-mini` vision instead.
Otherwise: no photo attached (button should be disabled), or the gateway returned 429/402. The model
response is validated against the enums; unknown values are dropped silently rather than
throwing, so a partial fill is expected behaviour, not a crash.
Owner: `src/lib/tagging.server.ts`.

### Download button does nothing
The client fetches the image into a Blob first. An expired signature or a CORS failure
rejects that fetch. Reload the page and retry.
Owner: `downloadResult` in `src/routes/try-on.tsx`.

### Data shows for one user in another user's session
Would mean a query is missing `.eq("closet_id", closetId)`. That clause is the entire
security model for anonymous closets — grep for it in any new query.

### A job is stuck on "running" forever
`processTryOn` threw before it could write a terminal status (worker timeout, for
example). The row keeps `status = running`. Delete it and re-run.

### Something renders differently after a Worker deploy but works in dev
Dev runs on Node; production runs on Cloudflare `workerd`. Anything needing native
binaries, `child_process`, or a real filesystem will only fail in production. Check the
server-runtime constraints before adding a dependency.
