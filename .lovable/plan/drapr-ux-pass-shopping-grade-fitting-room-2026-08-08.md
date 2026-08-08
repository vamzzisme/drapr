# Drapr — UX pass (shopping-grade fitting room)

Focus: make the fitting room feel like a shopping tool, not a form. Seven asks below, plus additions that matter for fashion apps.

## 1. Provenance + details on every drape

Two kinds of garments live side by side: pieces the user already owns (photographed, no price, no link) and pieces imported from a shopping link. The UI must read well for both — commerce fields are optional extras, never a required shape.

- Extend the garment record with optional `source_url`, `retailer`, `price`, `currency`, `size`, plus a `last_priced_at` stamp. The link importer fills these from the product page (JSON-LD `Product`/`offers`, then OG/meta fallbacks); owned pieces simply leave them empty, and any field can be edited by hand.
- Mark each piece as **owned** or **wishlist** (link imports default to wishlist, manual adds to owned) so the app knows which story to tell.
- Where it shows:
  - **Result lightbox** (primary): under the rendered image, one row per piece used — thumbnail, name, brand, colour, category, and where the user got it. Priced pieces add price, retailer and a "View product" link; owned pieces show "In your wardrobe" instead, with no empty price slot or dangling currency symbol.
  - **Result card** (compact): "2 pieces · from ₹3,240" only when at least one piece is priced; otherwise just the piece count, so the grid stays editorial.
  - **Garment detail dialog**: the commerce block renders only when there is something to show.
- Every piece — owned or shopped — gets a one-line AI note curated for the user ("cools your warm undertone; size up for the drape you like"). For owned pieces the note leans styling and pairing; for wishlist pieces it can weigh in on whether it is worth buying.
- The AI note is generated once per result, stored on the job, and reuses the stylist's existing profile/complexion context — no per-view model call.

## 2. Studio page: stop showing "On the rail"

For signed-in users, replace the raw garment grid on the home studio with a state-aware feed:

- **Your recent drapes** — the latest succeeded renders, tappable straight into the lightbox.
- **Not tried yet** — pieces with zero renders, prioritised by newest and by favourites.
- **Suggested pairs** — top+bottom (and shoe/accessory where present) combinations never rendered, built from the existing pairing logic, each with a one-tap "Drape this".

## 3. Fitting room: results without scrolling

- Move to a sticky two-pane layout: left = body shot + picks, right = **live result stage**. The stage shows the current selection's existing render if one exists, otherwise the in-progress canvas, otherwise a prompt.
- On mobile the stage becomes a sticky bottom sheet (peek bar with the latest result thumbnail + count) that expands over the picker; rendering auto-expands it. No scrolling required to see output.
- Selecting a combination that was already rendered instantly swaps that result into the stage instead of warning the user to scroll.
- The full results grid stays below as the archive.

## 4. Remove the numbered eyebrows and the permanent upload box

- Drop "01 — …" / "02 — …" labels; use plain section headings, or none where the UI is self-evident.
- The body shot becomes a compact avatar strip: current shot + other shots as small circles + a single "＋" tile that opens the upload dialog. The large upload field only appears when the user has no shots at all, or inside that dialog.

## 5. Images reloading on every render

Cause: stored images are served through freshly signed URLs generated on each fetch, so every wardrobe/jobs refetch hands React a new `src` string and the image component resets to its shimmer.

Fix on both sides:
- Return a stable URL per object — cache the signed URL server-side and reuse it until close to expiry, so repeat fetches return an identical string.
- Make the image component resilient anyway: keep the previously decoded image visible and skip the shimmer reset when the underlying object key is unchanged.

## 6. Accessory and jewellery accuracy + background removal off

- Background removal defaults to **off** in the garment dialog (toggle stays, with a hint that it helps flat-lay product shots and hurts jewellery).
- Prompt work in the try-on engine: per-slot instructions instead of one generic paragraph. Jewellery, watches, eyewear, bags and caps get explicit rules — preserve exact metal tone, stone count and shape, chain length, logo and hardware; place at the correct anatomical anchor (earlobe, wrist, bridge of nose); never resize or restyle; keep scale relative to the face/hand.
- Send small accessories at higher effective resolution and reference them individually in the prompt rather than folding them into a list.
- Add a per-result accuracy self-check line so a mis-drape is visible rather than silently accepted.

## 7. Privacy: signing in with ChatGPT/Gemini, and local rendering

Straight answer on feasibility:

- **Not feasible.** Neither OpenAI nor Google exposes a consumer OAuth flow that lets an app bill image generation to the user's personal ChatGPT or Gemini subscription. Their OAuth logins are identity only; API usage needs an API key (OpenAI) or a Google Cloud project (Gemini). "Sign in with ChatGPT and it renders on their account" cannot be built.
- **The closest real thing already exists**: bring-your-own-key. Their key, their account, their quota.
- **Local rendering is not realistic today** for photoreal garment draping — multi-gigabyte models, minutes per image in browser WebGPU, visibly worse results. Not worth building.

Worth doing instead, as a privacy posture:
- A clear privacy panel: what leaves the device, which engine handled each render, and an explicit statement that BYOK keeps renders on the user's own provider account.
- Per-result and per-photo delete, plus optional auto-purge of body shots and renders after N days.
- One-tap "delete everything" in account settings.
- Engine badge on each result so the user always knows where it was processed.

## Additional UX worth including

- **Compare view** — pick two results side by side; core to buy/skip decisions.
- **Verdict on each fit** — keep / maybe / pass, feeding the stylist and the "not tried yet" ranking.
- **Wishlist vs owned** — a filter and a wishlist total built on the owned/wishlist flag from section 1, so try-on doubles as a shopping shortlist without cluttering owned pieces.
- **Photo quality hint** — flag dark, cropped or angled body shots before spending a render.

## Share a look as a link

Looks already have public sharing (`share_slug` + the `/look/$slug` page). What is missing is sharing a **rendered fit** — the draped image itself, which is the thing people actually want a second opinion on.

- Add `share_slug` / `shared_at` to `tryon_jobs`, mirroring the outfits pattern, with a random unguessable slug.
- New public page `/fit/$slug`: the rendered image large, the pieces used underneath (name, brand, colour — plus price and "View product" only for pieces that came from a shopping link), the engine badge, and a "Build your own rail" call to action. No owner identity, no other renders, nothing else from the closet.
- Share affordances: a share icon on each result card and in the result lightbox — one tap creates the link, copies it, and uses the native share sheet on mobile. Tapping again while shared copies the same link; a "stop sharing" action revokes it and the page goes dead immediately.
- A clear indicator on any shared result so the user always knows what is public, plus a list of active links in account settings with one-tap revoke.
- Rich preview metadata on the public page (title, description, `og:image` pointing at the rendered fit) so the link unfurls properly in messaging apps.
- Privacy default: everything stays private until the user explicitly shares, and links are revocable at any time.

## Technical notes

- Migration: new nullable garment columns (`source_url`, `retailer`, `price`, `currency`, `size`, `last_priced_at`) plus an owned/wishlist flag defaulting to owned; `tryon_jobs.ai_note`, `share_slug`, `shared_at`, optional `verdict` — with GRANTs and owner-scoped RLS matching the existing tables.
- Signed-URL caching lives in `src/lib/storage.server.ts`; the image component gains a stable-key guard.
- Try-on prompt changes are contained in `src/lib/tryon/` (slot-aware prompt builder + providers).
- Fitting room restructure is `src/routes/_authenticated/try-on.tsx` plus a new result-stage component; the studio feed is `src/routes/index.tsx` plus a feed builder in `src/lib/`.

## Suggested phasing (approval between each)

1. Fitting room UX: sticky result stage, mobile sheet, eyebrow/upload cleanup, image-reload fix.
2. Provenance: garment fields, importer, product details + AI note in the result lightbox.
3. Studio feed: recent drapes, untried pieces, suggested pairs.
4. Accuracy + privacy: slot-aware prompts, background removal default off, privacy panel, purge/delete controls.
5. Share a fit as a public link (revocable, with rich previews).
6. Extras: compare view, verdicts, wishlist totals.