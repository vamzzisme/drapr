# Mistakes log

## Link-preview card drew a blank image panel
- When: `src/routes/api/og/look.$slug.tsx` - inlining the try-on render and garment photos into the satori/resvg card.
- Did: assumed stored images were PNG/JPEG and silently dropped anything else.
- Symptom: WhatsApp preview showed the title and "Styled by" but an empty grey left panel and blank piece thumbnails.
- Cause: `src/lib/image-compress.ts` saves every upload as **WebP** (`canvas.toDataURL("image/webp")`), and satori/resvg (`@cf-wasm/og`) cannot decode WebP - a WebP `<img>` renders as nothing, no error.
- Rule: anything that consumes stored images server-side must handle WebP. In the OG card, `inline()` re-encodes non-PNG/JPEG (and oversized) images to JPEG with `@cf-wasm/photon`. When the card output changes, bump `OG_VERSION` in `src/routes/look.$slug.tsx` - the card is CDN-cached for a day and chat apps cache by image URL.

## Shared-look images empty for anonymous visitors (the real cause of the blank preview)
- When: `loadSharedLook()` in `src/lib/share.server.ts` signing image URLs with `resolveImage()` for a visitor with no session (share page, WhatsApp crawler).
- Did: fixed only the WebP decoding and assumed signing worked, because images loaded fine while I was signed in.
- Symptom: preview card still had an empty left panel after the WebP fix; `inline()` got `null` sources.
- Cause: on deploys without R2 keys (and for legacy pre-R2 objects), `resolveImage` signs through Supabase Storage via `getAdmin()`. Without `SUPABASE_SERVICE_ROLE_KEY` (Vercel) that acts as the signed-in user - an anonymous request has no token, signing throws, and `resolveImage` swallows it and returns `null`. Storage policies only allowed `authenticated` reads.
- Rule: test public features signed out. Shared-look images go through `publicImage()`, which falls back to the anon storage client; migration `20261003120000_shared_look_images.sql` lets `anon` read exactly the objects of shared looks. Debug any preview with `/api/og/look/<slug>?debug=1`, sent with an admin's access token as `Authorization: Bearer <token>` (it 404s for everyone else).

## Audit claimed the try-on chain falls back to Studio Mock
- When: writing `docs/notes/audit.md` finding UX4 from a subagent's summary of `buildChain` in `src/lib/tryon/providers.server.ts`.
- Did: stated that when every engine fails the user gets the fake "PREVIEW COMPOSITE" mock image.
- Symptom: wrong finding in the audit; caught only when editing `buildChain` later.
- Cause: `"mock"` is in the `order` array, but the loop skips it unless `preferred === "mock"`.
- Rule: before an audit finding goes in the file, read the exact lines myself; subagent summaries of control flow are leads, not evidence.

## Re-audit written as a diff against the old audit
- When: user asked to "re-audit" `docs/notes/audit.md`.
- Did: kept old findings with ✅/"was X" scores and the old ideas list with ticks.
- Symptom: user saw long-gone items ("Dress the pixel", dual nav, footer status) and said the audit was stale - twice.
- Cause: a re-audit here means a fresh snapshot of the current app, not a changelog.
- Rule: a re-audit describes only what is true now: no fixed rows, no old scores, no references to removed things. Shipped ideas are deleted, not ticked.

## Try-on Download silently did nothing
- When: `downloadResult()` in `src/lib/tryon-format.ts`, used by the Download buttons in `src/routes/_authenticated/try-on.tsx`.
- Did: fetched the signed storage URL (`job.resultSrc`) from the browser, built a blob link and revoked it straight after `click()`; called it with `void`, so errors vanished. I also assumed "browser fetch of a signed R2 URL works" just because this code existed, and built the (now removed) "Share image" on it.
- Symptom: user reported "download image is not working" - no file, no error.
- Cause: a cross-origin `fetch()` of an R2/Supabase signed URL needs a CORS rule on the bucket, which is not something this repo controls or can see; and revoking the object URL synchronously after `click()` cancels the download in some browsers. R2 also doesn't document `response-content-disposition`, so a "download" signed link isn't an option.
- Rule: browser code never `fetch()`es storage URLs for their bytes. Go through the server (`downloadTryOn` server fn -> `tryOnDownload()` in `src/lib/tryon.server.ts`), revoke object URLs on a timeout, and never `void` a user-triggered promise without a `.catch` that shows a toast.

## Free engine draped the trousers photo's shirt over the chosen shirt
- When: `hfProvider.run` in `src/lib/tryon/providers.server.ts`, chaining one garment per call through `HF_SPACES` (WeShopAI first).
- Did: treated every try-on space as "drapes the garment you give it", so a shirt + trousers outfit fed the trousers step to WeShopAI too. I also described this chaining as working in the multi-garment plan without checking what each space changes.
- Symptom: user saw the shirt from the trousers product photo (a model wearing it) on the render; the shirt they picked was gone.
- Cause: WeShopAI has no garment-type input - it re-dresses the whole body from the garment photo. Only CatVTON/OOTDiffusion (upper/lower/overall) and IDM-VTON (upper) repaint one masked region.
- Rule: every `SpaceConfig` declares `drapes` and `wholeOutfit`; garments pick spaces through `spacesFor()` (whole-outfit spaces only for a first top/dress, never trousers). The test "trousers never go to a whole-outfit space" in `tests/unit/server.test.ts` guards it. Before adding a space, check whether it takes a category or re-dresses everything.

## Preview opened on the wrong port
- When: starting the Drapr dev server from the browser pane (`drapr` entry in the workspace `../.claude/launch.json`).
- Did: first put a `launch.json` inside `drapr/.claude/` (the pane only reads the workspace one), then wrote `bun --cwd drapr run dev` (bun printed its help), then let the pane auto-pick 8081.
- Symptom: the tab at `localhost:8081` was blank; `curl` got connection refused.
- Cause: `vite.config.ts` binds 8080 whatever the launcher says, so the pane's port and Vite's port drifted apart.
- Rule: the entry is `bun run --cwd=drapr dev` with `"autoPort": false`; if 8080 is taken, free it instead of moving the port.

## Reset Neon's public schema and took the Data API's JWT functions with it
- When: re-applying `neon/migrations/0001_schema.sql` to the Neon `main` branch during the Lovable Cloud move (2026-12-01).
- Did: ran `drop schema public cascade; create schema public;` to clear a half-applied migration.
- Symptom: re-apply failed with `schema "auth" does not exist`; `auth.user_id()` was gone and `neon config plan` showed Data API as not provisioned.
- Cause: Neon installs the `pg_session_jwt` extension (which owns the `auth` schema and `auth.user_id()`) into `public`, so the cascade dropped it.
- Rule: never drop `public` on a Neon branch. Drop the app's own tables, or restore the branch (`neon branches restore main ^self@<time> --preserve-under-name <name>`), then `create extension if not exists pg_session_jwt` and `neon deploy` if `neon config plan` shows missing services. Neon also refuses triggers on `neon_auth` tables, so user-created side effects live in app code.

## Added a column on Neon and the app still said it didn't exist
- When: applying `neon/migrations/0004_fit_for.sql` (new `garments.fit_for`, `profiles.dresses_as`) to Neon `main` with psql, then shipping code that writes `fit_for` (2026-12-01).
- Did: checked the columns with psql and called it done.
- Symptom: adding a piece failed with `column "fit_for" of relation "garments" does not exist`, though `information_schema` showed the column.
- Cause: the app talks to the database through Neon's Data API (PostgREST), which caches the table layout. psql DDL doesn't refresh that cache.
- Rule: after every schema change, run `neon data-api refresh-schema --database neondb --branch <main|dev>` for each branch you migrated, then check a real request reads the new column before shipping code that uses it.

## CI "Checks" failed on every push, unnoticed
- When: pushing to `main` (2026-12-01/02); only checked the Vercel deploy, never GitHub Actions.
- Did: treated a Ready Vercel deploy as "shipped"; the user got "Run failed" emails.
- Symptom: `bun install --frozen-lockfile` in `.github/workflows/checks.yml` → `GET https://europe-west1-npm.pkg.dev/lovable-core-prod/sandbox-npm-cache/... - 403`.
- Cause: `bun.lock` entries written in the Lovable sandbox point at Lovable's private npm cache; it works locally only from bun's cache. Vercel's build doesn't care, CI does.
- Rule: after a push, also reproduce CI on a clean copy (`git archive HEAD | tar -x -C $(mktemp -d)` → `bun install --frozen-lockfile && bunx tsc --noEmit -p . && bun run test`). `grep -c lovable-core-prod bun.lock` must be 0; rewrite any hits to `https://registry.npmjs.org/` (same sha512).

## "Tag it for me" hung for 5 minutes, then "error with your deployment"
- When: `tagGarmentPhoto` → `autoTagGarment` → `chatJson` in `src/lib/ai-chat.server.ts`.
- Did: model calls in `tryTarget` used `fetch` with no timeout, and tagging used the "smart" tier, whose Gemini models were all answering 503/429.
- Symptom: Vercel log "Task timed out after 300 seconds", request 504; the browser showed a deployment error.
- Cause: a provider that never answers holds the function until Vercel kills it; retries on overloaded models added more waiting.
- Rule: every outbound AI fetch gets an abort timeout (`CALL_TIMEOUT_MS`) and the chain a total budget (`CHAIN_BUDGET_MS`); quick user-facing calls use `resolveChatTarget("fast")` (flash-lite answered in 2.8s).

## Garment cut-outs silently never ran; the drape copied the shop model's outfit
- When: `isolateGarment` / `cutPieces` in `src/lib/background-removal.ts`, called from `cutOutPieces` in `src/routes/_authenticated/try-on.tsx` before every drape.
- Did: ran BiRefNet_lite on WebGPU on every device with a WebGPU adapter, and trusted the `console.warn` fallback.
- Symptom: `garments.cutout_key` stayed null for new pieces; the engine got the raw shop photo (model's face, other clothes, "Brand Rating" badge) and drew a plaid shirt for a white-and-plaid top. In the browser: "Too many storage buffers in shader. Current: 11, Max is 10".
- Cause: BiRefNet's WebGPU shaders need 11 storage buffers per stage; many GPUs allow 10. On wasm it hits `std::bad_alloc`. After one failed WebGPU run, every later ONNX run in the page fails too, so a same-page CPU retry doesn't work.
- Rule: BiRefNet runs only when `adapter.limits.maxStorageBuffersPerShaderStage >= 11` (`matteFits`); otherwise the segformer outline alone is the cut-out. Check `cutout_key` in the DB after a drape, not just the result.

## Try-on prompt trusted a tagged colour word over the picture
- When: `description` for each piece in `src/lib/tryon.server.ts` (engine and edit pass) feeding `kleinPrompt`.
- Did: sent `colour brand name category` ("beige Mynta Colorblocked plaid snap-front top tops").
- Symptom: FLUX.2 klein 4b followed "beige"/"plaid" and drew an all-plaid shirt.
- Cause: the tagger's single colour word was wrong for a two-colour piece, and `notes` is styling advice ("Pair with a simple white top"), not a description.
- Rule: send the piece's name only and tell the model to copy colours and panels from the image. Never put `notes` in an engine prompt.

## Pushed with a failing test
- When: shipping 024c541 with `bun run test 2>&1 | grep -E "^ *[0-9]+ (pass|fail)" && git commit … && git push`.
- Did: gated the commit on grep finding the summary line, which it finds whether tests pass or fail.
- Symptom: "27 pass, 1 fail" and the push went out anyway; `tests/unit/server.test.ts` crashed with "Export named 'cleanKey' not found" because it mocks `src/lib/storage.server` with a fixed export list.
- Cause: grep's exit code says the line exists, not that it says "0 fail"; and new exports on a mocked module break every test that mocks it.
- Rule: gate on `bun run test` itself (`bun run test && git commit …`). Put pure helpers in their own module (like `src/lib/marked.ts`), not in `storage.server.ts`, which tests mock.

## Push to main looked done but wasn't
- When: shipping with `git push origin redesign/lively:main 2>&1 | tail -1` (2026-12-05).
- Did: trusted the last output line of the push.
- Symptom: the output ended "Everything up-to-date" / a redirect notice, but `git ls-remote origin refs/heads/main` still showed the old commit.
- Cause: GitHub now prints "This repository moved ... vamzzisme/drapr.git" on every push, so `tail -1` hides the real result line.
- Rule: push without `tail`, then confirm with `git ls-remote origin refs/heads/main` that main equals the branch tip before polling Vercel.

## Try on page crashed in production only
- When: `src/routes/_authenticated/try-on.tsx`, the `wearable` filter reading `selectedIds` (2026-12-05).
- Did: checked the change on the local dev server only, then shipped.
- Symptom: live `/try-on` showed "This page didn't load"; console `ReferenceError: Cannot access 'W' before initialization` inside `.filter`.
- Cause: `selectedIds` was declared ~50 lines below the filter that reads it. The read only runs when `dressesAs` isn't "any" and a piece's `fit_for` doesn't match, so it hit on the live account's data but short-circuited locally. TypeScript doesn't flag a const read before its declaration inside a callback that runs in the same render.
- Rule: declare a value before any code that reads it in the same render. After a ship, open the changed pages on drapr.vercel.app (signed in, phone size) and read the console.

## Header item added without checking desktop
- When: adding the notifications bell to `src/components/atelier/site-chrome.tsx` (26251b9).
- Did: wrapped the bell and the phone menu button in one div as a third header child, and only checked phone width before shipping.
- Symptom: on desktop the header's `md:flex md:justify-between` spread three items, so the nav links moved to the middle.
- Cause: the desktop header expects exactly two children (wordmark, nav).
- Rule: desktop-only additions go inside the `<nav>`; phone-only ones in a `md:hidden` wrapper. Check 1280px and 375px before every header change ships.

## Searched the wrong database for production drapes
- When: looking for recent real drapes (shoes, necklace, handbag) for a marketing post, 7 Dec 2026, with `bun --env-file=.env.local` and then `.env.neon` (NEON_BRANCH=dev).
- Did: queried `tryon_jobs` through those two `DATABASE_URL`s, found no necklace or handbag drape and reported "none exist".
- Symptom: the owner's 7 Dec drapes (jobs 7543e7e3…, 0d2ed61e…, 502452b9…, 16:21 to 17:10 UTC) are on Neon `main`; neither env file returned them (the `.env.local` copy's newest job was 14:42 UTC).
- Cause: neither local env file points at the live `main` data. Unverified which branch `.env.local` targets.
- Rule: for production rows, confirm the branch first (`neon branches list`, or the Vercel production env) and check the newest `created_at` against today's activity before concluding something doesn't exist. R2 keys from `.env.local` do read production files (`.lab/get2.ts`).

## Changed the site title in the root route only
- When: making the tagline consistent, 8 Dec 2026; edited `title` and the `og/site?v=` cache key in `src/routes/__root.tsx`.
- Did: assumed the root head sets the title and preview image for every page.
- Symptom: after deploy, drapr.vercel.app still showed the old title and `og/site?v=2`.
- Cause: `src/routes/index.tsx` sets its own `title` and `og:title`, and `pageSeo()` in `src/lib/seo.ts` sets `og:image` for every public page, both overriding the root.
- Rule: grep all of `src/` for the old string (`grep -rn "<old text>\|og/site?v" src`) before changing a title, tagline or preview image, and check the live page after deploy.

## Test renders used up production's free Cloudflare allowance
- When: testing drape prompts on 9 Dec 2026 with direct `@cf/black-forest-labs/flux-2-klein-9b` calls from `bun --env-file=.env.local`.
- Did: ran 9 test renders on the 9B model (about 1,430 neurons each) without checking the day's usage.
- Symptom: the account passed Cloudflare's 10,000-neuron free daily allowance (20,300 used); klein then failed with "Drapr Free has used today's free allowance" locally and in production.
- Cause: `.env.local` uses the same `CLOUDFLARE_AI_TOKEN` / account as production, and the account is on the free allowance, so every test render spends production's daily budget.
- Rule: before any test render, check today's neurons (the GraphQL query in `cloudflareUsage()` in `src/lib/admin.server.ts`), test on 4B (about 58 neurons) unless 9B is the point, keep 9B tests to 2 or 3, and say the cost up front.

## Catchy taglines in product UI
- When: the Compare dialog title in `src/components/atelier/compare-looks.tsx`.
- Did: wrote "Two looks. One decision." as the dialog title.
- Symptom: Vamshi asked for it to be removed as non-human, non-relatable copy.
- Cause: a slogan where a plain label was needed; it says nothing a person needs to act.
- Rule: titles, buttons and messages in the app name the thing or the action in plain words ("Compare looks"). No two-beat slogans or clever phrasing unless he asks for a playful tone (the Pro plan on /pricing is the one place he did).

## Pink kurta draped orange, then neon
- When: draping "Embroidered pink kurta set" (tagged pink) on a night photo, 24 Dec 2026 (jobs 5039f267, f69a9c1e).
- Did: on 20 Dec (bdea8d8) took colour words out of the drape prompt and relied on the photo alone for the colour.
- Symptom: cloth near rgb(173,81,80) came out near (246,196,162); a green set came out pale mint. WeShopAI, tried first for a single piece, gave neon pink.
- Cause: FLUX.2 klein relights clothes like a studio shot and drifts without a colour to hold on to. The Hugging Face Spaces take no prompt, so no rule reaches them.
- Rule: send the colour measured from the photo (`src/lib/cloth-colour.ts`), tied to "the parts that are #hex", never "its cloth is #hex" (that repainted a maroon dupatta green). Check colour changes on a dark photo and a two-colour set, not only daylight shirts.
