# Drapr — Phase 4 Plan

## Shipped (already working)

- Anonymous + Google/Email auth, closet claiming on first sign-in.
- Garment CRUD, body photos, outfits (Looks), try-on job pipeline.
- Generative try-on with provider fallback chain (Lovable AI, Gemini BYOK, OpenAI BYOK, mock).
- Deletable/saveable/downloadable results, grainy generation animation, duplicate-pair guard.
- Editorial design system, mobile drawer, character-level roll-text hover, admin feedback inbox.
- Admin usage dashboard.

## What is left out

1. Cloudflare R2 storage migration.
2. Outfit-level try-on (render a full Look, not one garment).
3. AI stylist suggestions (recommend outfits from wardrobe + measurements + occasion).

## Phase 4 — Storage scale + multi-garment try-on + AI stylist

### Step 1 — Cloudflare R2 storage migration

The storage abstraction in `src/lib/storage.server.ts` already supports R2 as soon as the credentials are present. This step finishes the migration and adds a public bucket URL.

- Add `R2_PUBLIC_URL` to the environment + `storage.server.ts` so R2 objects can be served directly without a signed request when the bucket is public.
- Preserve the existing Supabase Storage fallback: if R2 env vars are missing, the app keeps using the `wardrobe` bucket.
- Backfill existing stored objects: copy current Supabase Storage keys (`garments/*`, `body/*`, `tryon/*`) into the R2 bucket keyed the same way, then update `image_url` references where needed. No schema changes are required.
- Add delete-object safety in `removeObject` for R2 (already present in the abstraction but needs public URL handling).
- Verify on preview that uploads, reads, and deletes still work with both backends.

Required secrets from you: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.

### Step 2 — Outfit-level try-on

Currently the fitting room renders one garment at a time. This step adds the option to render a saved Look as a whole outfit onto the selected body photo.

- Add a new `tryon_jobs` input shape: `outfit_id` (nullable, mutually exclusive with `garment_id`).
- Add a server function `queueOutfitTryOn` and reuse `processTryOn` with a new provider path.
- Add a composite garment prompt builder in `src/lib/tryon/providers.server.ts`: gather all garments in the outfit, build a structured description, and send it to the image model.
- Update the Fitting Room UI with an "Outfit" selector alongside the single-garment picker.
- Show the outfit's name and pieces in the result card; support save/download/delete like single-garment results.
- Duplicate-guard extends to outfit + body photo pairs.

### Step 3 — AI stylist suggestions

Add an AI stylist that recommends outfits from the user's current wardrobe based on their body measurements and a chosen occasion.

- Add a new `/stylist` route in the authenticated group.
- Server function `suggestOutfits`: read the user's wardrobe, measurements, and chosen occasion; call Gemini Flash (or OpenAI if the user has supplied a key) to return a ranked list of outfits as JSON.
- Each suggestion links to a generated outfit so the user can save it directly as a Look, or run an outfit-level try-on.
- UI: occasion selector, generated reasoning text, and a preview grid of suggested garments.
- Fallback: if the AI call fails, return a simple rule-based suggestion (e.g. favourite pieces + matching category rules).

### Step 4 — Documentation & polish

- Update `ROADMAP.md`, `README.md`, and `TROUBLESHOOTING.md` with the new features and R2 setup steps.
- Add route head metadata for `/stylist` and any new pages.
- Mobile responsiveness pass for the new screens.

## Out of scope (considered, not scheduled)

- Public sharing of Looks by link.
- Wardrobe analytics (cost per wear, neglected pieces).
- Calendar of worn outfits.
- In-app feedback triage view.

## Acceptance criteria

- R2 credentials active → all uploads/reads/deletes use Cloudflare R2; missing credentials → app continues on Supabase Storage without code changes.
- A saved Look can be rendered as a full outfit onto a body photo and saved/downloaded.
- The AI stylist returns at least one outfit suggestion for a non-empty wardrobe and an occasion.
- Lint, typecheck, and build pass; every new route has unique head metadata.

## Blockers — need from you

Cloudflare R2 credentials so Step 1 can be wired and tested:
- R2_ACCOUNT_ID
- R2_ACCESS_KEY_ID
- R2_SECRET_ACCESS_KEY
- R2_BUCKET_NAME
- R2_PUBLIC_URL (optional but recommended for direct public URLs; otherwise we keep signed URLs)
