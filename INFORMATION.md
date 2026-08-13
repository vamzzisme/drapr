# Drapr — Technical Information

The deep reference. Every feature, where its code lives, what it writes, and how it can
fail. Written so you can jump straight from a symptom to the file that owns it.

---

## 1. Stack and shape

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | **TanStack Start v1** (React 19 + Vite 7) | File routes in `src/routes`. `src/routeTree.gen.ts` is generated — never edit. |
| Styling | **Tailwind v4** via `src/styles.css` | Tokens only; no `tailwind.config.js`. |
| Backend | **Lovable Cloud (Supabase)** | Postgres + Auth + Storage. |
| Server code | `createServerFn` (typed RPC) | No edge functions. Raw HTTP would live in `src/routes/api/*`. |
| AI | **Lovable AI Gateway** | Gemini for tagging and generative try-on. |
| Runtime | Cloudflare Worker (`workerd`) | No `sharp`, no `child_process`, no native modules. |

### Import boundary rules (breaks the build if violated)

- `*.server.ts` files are **blocked from client bundles**. Never import one from a route
  or component.
- Route/component code imports `src/lib/wardrobe.functions.ts` only. That file is a thin
  wrapper: every handler does `await import("./x.server")` **inside** the handler.
- `process.env` is read inside handlers, never at module scope.

---

## 2. Module map

```
src/
├── routes/
│   ├── __root.tsx          shell, fonts, head defaults, auth state listener, <Toaster/>
│   ├── index.tsx           Public landing (hero, guest render, extension install, FAQ)
│   ├── extension.tsx       MV3 extension install guide + troubleshooting
│   ├── wardrobe.tsx        garment grid + filters
│   ├── try-on.tsx          fitting room: body-shot strip, picker, sticky result stage, results grid
│   ├── looks.tsx           outfits
│   ├── account.tsx         profile + measurements + Settings section (engine, cutouts, keys)
│   ├── pricing.tsx         public pricing (footer link)
│   ├── privacy.tsx         public privacy policy (footer link)
│   └── auth.tsx            sign in / sign up / Google
├── components/atelier/
│   ├── site-chrome.tsx     header (nav + signed-in user menu), footer, feedback entry
│   │                        also owns the mobile menu (open state, Escape, scroll lock)
│   │                        and the pointer listener that positions the ink-fill origin
│   ├── garment-dialog.tsx  add/edit garment + "Auto-tag with AI"
│   ├── image-field.tsx     file picker → client-side compression → data URL
│   ├── generating-canvas.tsx  grainy dot-field render animation
│   └── feedback-dialog.tsx feedback capture
└── lib/
    ├── wardrobe.functions.ts  ALL server functions (the only server entry for the UI)
    ├── wardrobe.server.ts     garments, body photos, outfits, settings
    ├── tryon.server.ts        job lifecycle, delete, save flag
    ├── tryon/providers.server.ts  engine chain + prompts
    ├── tagging.server.ts      AI auto-tagging
    ├── account.server.ts      profile read/write
    ├── auth.server.ts         bearer-token verification (getViewer/requireViewer)
    ├── closet.server.ts       closet resolution + anonymous-closet claiming
    ├── storage.server.ts      R2-or-Cloud storage abstraction + signed URLs
    ├── feedback.server.ts     feedback insert
    ├── db.server.ts           service-role client (getAdmin)
    ├── queries.ts             react-query queryOptions + enums + pretty()
    └── image-compress.ts      browser-side downscale/compress before upload
```

---

## 3. Identity model — the single most important concept

There are **two** identities and they are deliberately decoupled:

1. **Closet** — the unit of ownership. Every garment, body photo, outfit, try-on job and
   feedback row hangs off `closet_id`.
2. **User** — optional. A closet may have `user_id = null` (anonymous device closet).

`requireClosetId()` in `src/lib/closet.server.ts` resolves it:

```
signed in  → closet WHERE user_id = viewer.userId
           → else claim the cookie closet (UPDATE ... WHERE user_id IS NULL)
           → else create a new owned closet
signed out → closet id from the encrypted http-only cookie (`atelier_closet`)
           → else create an anonymous closet and store it in the cookie
```

The cookie is sealed with the `CLOSET_COOKIE_SECRET` secret.

**Bug-hunting note:** the claim only fires when `user_id IS NULL`. If a device cookie
points at a closet already owned by someone else, the claim silently no-ops and a fresh
closet is created. That is intentional (prevents closet theft) but looks like "my items
vanished" — check `closets.user_id` first.

### Auth token flow

The browser Supabase client holds the session. `src/start.ts` registers a client-side
`functionMiddleware` that attaches `Authorization: Bearer <token>` to every server-function
call. `getViewer()` verifies it with `auth.getClaims`. **No header → treated as signed out,
never an error.**

The header reads `accountQuery`. Signed-in users get a profile menu containing avatar or
initial, display name, email, a link to profile/measurements, and a log-out action. Log-out
cancels queries, clears protected cache data, signs out, then replaces history with `/auth`.
The mobile drawer renders the same identity and action set inline.

---

## 4. Database

All tables are in `public`, all are **service-role only** except `profiles`. The browser
never queries them directly — everything flows through server functions using `getAdmin()`.

| Table | Key columns | Owner |
| --- | --- | --- |
| `closets` | `user_id` (nullable) | itself |
| `garments` | `name, brand, category, colour, season, occasion, notes, image_key, image_url, is_favourite` | `closet_id` |
| `body_photos` | `label, image_key, image_url, is_primary` | `closet_id` |
| `outfits` | `name, notes, is_favourite` | `closet_id` |
| `outfit_pieces` | `outfit_id, garment_id, position` | via outfit |
| `tryon_jobs` | `status, engine, attempted_engines, body_photo_id, garment_id, result_key, result_url, error_message, is_saved, started_at, finished_at` | `closet_id` |
| `closet_ai_keys` | `openai_key, preferred_engine` | `closet_id` |
| `feedback` | `kind, message, email, page_path, user_agent` | `closet_id` (nullable) |
| `profiles` | `display_name, avatar_url, height_cm, weight_kg, chest_cm, waist_cm, hips_cm, shoe_size, preferred_size` | `user_id` (RLS: own row only) |

Enums: `garment_category`, `garment_season`, `garment_occasion`, `tryon_engine`
(`mock | hf_spaces | openai_byok | lovable_ai`), `tryon_status`
(`queued | running | succeeded | failed`), `feedback_kind` (`bug | feature | design | other`).

`profiles` rows are created automatically by the `on_auth_user_created` trigger →
`handle_new_user()`. `updated_at` on every table is maintained by `touch_updated_at()`.

**Why service-role-only policies?** Signed-out users have no `auth.uid()`, so RLS cannot
express "my device cookie". Ownership is therefore enforced in server code: *every* query
carries `.eq("closet_id", closetId)`. If you add a new query, that clause is mandatory —
it is the entire security model for anonymous closets.

---

## 5. Images and storage

`src/lib/storage.server.ts` is a two-backend abstraction:

- `storageBackend()` returns `"r2"` when all R2 env vars are present, otherwise `"cloud"`
  (Supabase Storage, bucket `wardrobe`, private).
- Uploads arrive from the browser as **data URLs**. `image-compress.ts` downscales and
  re-encodes first, so a 6 MB phone photo lands as a few hundred KB.
- `putObject(key, dataUrl)` writes; `signedUrl(key)` mints a 6-hour signed link;
  `resolveImage(key, url)` returns whichever is available.
- DB rows store the **key**, not a URL. Signed URLs are minted per read, so links in old
  screenshots/tabs expire — that is expected, not a bug.
- `removeObject` is called on garment, body-photo and try-on-result deletion. It is
  best-effort (`.catch(() => undefined)`): a storage miss never blocks the DB delete.

R2 is not wired up yet — see `ROADMAP.md`.

---

## 6. Try-on pipeline

### Lifecycle

```
queueTryOn  → INSERT tryon_jobs (status=queued)
processTryOn→ UPDATE status=running, started_at
            → load body photo + garment + closet settings
            → runChain(preferredEngine, input)
            → putObject(result) → UPDATE status=succeeded, result_key, engine, finished_at
            → on throw:          UPDATE status=failed, error_message, attempted_engines
```

The UI queues and then immediately processes, polling `tryOnJobsQuery` for progress.
While a job is `queued`/`running` the card renders `<GeneratingCanvas/>`.

### Engine chain — `src/lib/tryon/providers.server.ts`

`buildChain(preferred, input)` orders the providers, `runChain` walks them and records
each attempt in `attempted_engines`:

| Engine | How it works | Typical failure |
| --- | --- | --- |
| `lovable_ai` | Gemini image model via the AI Gateway with a photorealistic draping prompt (preserve face, pose, lighting, background). | 429 rate limit / 402 out of credits. |
| `hf_spaces` | Free public Space inference. | Cold start, queue full, Space offline. |
| `openai_byok` | Your key from `closet_ai_keys.openai_key`. | Bad/expired key, quota. |
| `mock` | Deterministic composite. Always succeeds. | — |

**Quality note:** the mock engine is what produced the "flat rectangle pasted on the
photo" look. If a result looks pasted, check `tryon_jobs.engine` for that row — it almost
certainly says `mock`, meaning the real engines all failed and `error_message` /
`attempted_engines` will tell you why.

### Result actions (`/try-on`)

| Action | Server fn | Effect |
| --- | --- | --- |
| Save / unsave | `saveTryOn` | toggles `tryon_jobs.is_saved` |
| Save as look | `addOutfit` | creates an outfit containing the garment |
| Download | *client only* | fetches the (signed or data) URL → Blob → `drapr-<garment>.png` |
| Delete | `removeTryOn` | deletes the row **and** the stored image |

Download runs entirely in the browser; a CORS or expired-signature failure surfaces as a
rejected fetch, so if a download does nothing, re-render or reload to mint a fresh URL.

---

## 7. AI auto-tagging

`src/lib/tagging.server.ts` sends the garment photo to the Lovable AI Gateway (Gemini
Flash) and asks for structured JSON: `name, brand, colour, category, season, occasion,
notes`. `garment-dialog.tsx` merges the response into the form — **nothing is saved until
you press save**, so a bad suggestion is always editable.

Guards to know about:
- Category/season/occasion are re-validated against the enums; an unknown value falls back
  to the current form value rather than throwing.
- Requires a photo. The button is disabled without one.
- Gateway `429` (rate limit) and `402` (credits exhausted) are surfaced as toasts.

---

## 8. Feedback

`FeedbackDialog` (footer, every page) → `sendFeedback` → `feedback.server.ts` → insert.
Captured: kind, message, optional email (falls back to the signed-in email), the current
`pathname`, and a truncated user agent. Closet id is attached when resolvable.

### Admin inbox (`/feedback`)

Admins get an extra `Feedback` nav link and an inbox at `/feedback` (under the
`_authenticated` layout). It lists every submission newest-first with a debounced text
search across message / email / page path, plus kind filters.

Roles live in `public.user_roles` (`app_role` enum: `admin | moderator | user`) — never on
`profiles`. `public.has_role(uuid, app_role)` is a `SECURITY DEFINER` helper used by RLS.
`admin.server.ts` re-checks the role server-side on every read, so the page is not merely
hidden in the UI. Grant admin with:

```sql
insert into public.user_roles (user_id, role) values ('<auth user id>', 'admin');
```

---

## 9. Server function inventory (`src/lib/wardrobe.functions.ts`)

| Function | Method | Purpose |
| --- | --- | --- |
| `getWardrobe` | GET | garments + body photos + outfits, with resolved image URLs |
| `getSettings` / `updateSettings` | GET/POST | engine + BYO key |
| `addGarment` / `editGarment` / `favouriteGarment` / `removeGarment` | POST | garment CRUD |
| `addBodyShot` / `makeBodyShotPrimary` / `removeBodyShot` | POST | body photos |
| `addOutfit` / `removeOutfit` | POST | looks |
| `queueTryOn` / `processTryOn` / `getTryOnJobs` | POST/GET | try-on lifecycle |
| `removeTryOn` / `saveTryOn` | POST | result delete / save flag |
| `tagGarmentPhoto` | POST | AI auto-tagging |
| `getAccount` / `updateAccount` | GET/POST | profile + measurements |
| `sendFeedback` | POST | feedback |
| `checkIsAdmin` / `getFeedbackList` | GET/POST | admin role check + feedback inbox search |

Every input is validated with Zod at the boundary. All ids are `z.string().uuid()`.

---

## 10. Client data layer

`src/lib/queries.ts` holds the `queryOptions`: `wardrobeQuery`, `settingsQuery`,
`tryOnJobsQuery`, `accountQuery`. Mutations invalidate the relevant key on success.
`__root.tsx` subscribes to Supabase auth state changes and, on sign-in/out, invalidates
the router **and** clears the query cache — this is what makes the closet claim appear
immediately after sign-in.

---

## 11. Secrets and environment

Server-side (never exposed to the browser): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`SUPABASE_PUBLISHABLE_KEY`, `LOVABLE_API_KEY`, `CLOSET_COOKIE_SECRET`.
Browser: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.

A user's OpenAI key is **not** an env secret — it is per-closet data in `closet_ai_keys`.

---

## 12. Invariants — break these and things get weird

1. Every DB query filters by `closet_id` (or `user_id` for `profiles`).
2. Server functions never return `Response`, streams, or class instances — plain DTOs only.
3. Storage keys, not URLs, are persisted.
4. No colour literals in components; tokens only (see `DESIGN.md`).
5. `try-on` results are immutable — regenerate rather than edit.
6. Anonymous closets must keep working; never gate a core flow behind sign-in.
7. No ad-hoc font sizes. Sizes come from `--text-*` tokens via `text-display-*`,
   `copy*`, `micro` (see `DESIGN.md` §3.2). A `.display` element always carries a
   `text-display-*` class — `.display` alone sets only the family.
8. Every screen must survive 390px: no horizontal scroll, nav collapses below `md`,
   primary actions are full-width on mobile, hover-only controls stay visible on touch
   (see `DESIGN.md` §4).
