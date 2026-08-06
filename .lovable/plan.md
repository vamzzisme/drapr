# AI Virtual Try-On & Digital Wardrobe — Revised Phase 1

Reordered per your direction: backend + working try-on first, full auth later.

## Repository audit (verified)

- TanStack Start v1 (React 19, Vite, TypeScript), TanStack Router file routes, TanStack Query, Tailwind v4, shadcn/Radix kit, zod, react-hook-form, sonner.
- `src/routes/` has only `__root.tsx` and the blank placeholder `index.tsx`. `src/lib/` has only error/util helpers. `src/components/` has only `ui/`.
- No database, storage, auth, or env config exists yet.
- Not Next.js — Prisma/Clerk/Vercel aren't usable. TanStack Start + Supabase (via Lovable Cloud) is the path.

## How "auth later" works without repainting later

Supabase RLS needs a user id to scope rows. Instead of skipping it, Phase 1 uses **anonymous Supabase sessions**: on first visit the app silently signs the visitor in anonymously, so every row is already owned by a real `auth.uid()`. Nothing in the UI mentions accounts. When you're ready, adding email/Google sign-in is a link-identity call — zero data migration, zero schema change, no rewrite of policies.

## Design direction (committed)

**Not** the default AI look. No Inter, no purple gradient, no centered hero-with-three-cards.

- **Typography**: `Bodoni Moda` — extreme-contrast high-fashion serif — at huge display sizes for headlines, tightly tracked and set in ALL CAPS or oversized lowercase. Paired with `Space Grotesk` for UI/labels and `JetBrains Mono` for micro-labels (item codes, job status, timestamps). Loaded via `<link>` in `__root.tsx`; families declared as `@theme` tokens in `src/styles.css`.
- **Palette**: Paper & Ink — bone `#f5f3ee`, warm grey `#e8e4dd`, near-black `#0d0d0d`, plus one acid accent for interactive state. All as semantic oklch tokens; no hardcoded colour classes anywhere.
- **Layout**: editorial/magazine. Asymmetric broken grid, garments bleeding off the viewport edge, rules and hairlines instead of card shadows, oversized numerals as section markers, generous negative space. Wardrobe is a masonry-ish contact sheet, not a uniform card grid.
- **Motion**: restrained and expensive — slow image reveals with clip-path wipes, hover states that shift type rather than scale boxes, a marquee ticker of garment metadata.

## Phase 1 — backend + working try-on (no login UI)

### 1. Backend
Enable Lovable Cloud (Supabase). One migration creating:
`profiles`, `wardrobe_items`, `garment_images`, `tags`, `item_tags`, `outfits`, `outfit_items`, `tryon_jobs`, `user_api_keys` (encrypted BYO key), `body_photos`.
- Enums: category (tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery, watches, accessories), season, occasion, job status (queued, running, succeeded, failed).
- Every table: explicit GRANTs, RLS enabled, owner-scoped policies on `auth.uid()`.
- Trigger auto-creates a profile on (anonymous or real) signup.
- Literal INSERTs seeding a demo wardrobe so the first screen has content.

### 2. Storage — Cloudflare R2
`src/lib/r2.server.ts` wrapping the S3-compatible API (put / delete / presigned GET). Uploads flow through a server function that validates MIME type and size; R2 credentials never reach the browser. Client compresses to ~200KB before upload. Free tier: 10GB, zero egress.

### 3. Try-on engine — provider abstraction
`src/lib/tryon/` with one `TryOnProvider` interface and three implementations:
- `mock` — instant local composite, for development
- `hf-spaces` — Hugging Face Spaces free tier (IDM-VTON / OOTDiffusion via `@gradio/client`); free, queued, garment-faithful
- `openai-byok` — user's own OpenAI key from Settings, image-edit based

Automatic fallback chain HF → OpenAI → mock, recorded per job. Jobs are rows in `tryon_jobs` written by a server function, executed server-side, polled by the UI with TanStack Query — no long-lived worker needed.

Honest caveat: GPT image editing renders a convincing *look* but is not garment-preserving; IDM-VTON preserves the actual garment far better but queues and sometimes fails. The fallback chain and a per-job provider badge make this visible rather than surprising.

### 4. Routes (all public in Phase 1)
- `src/routes/index.tsx` — rewritten: editorial landing + straight into the app
- `/wardrobe` — contact-sheet grid, search, category/season/colour filters
- `/wardrobe/$itemId` — detail, edit, delete
- `/upload` — body photo + garment upload flow
- `/tryon` — pick body photo + garment, run job, live status, result viewer
- `/outfits`, `/outfits/$outfitId` — composer, save, favourite
- `/settings` — BYO OpenAI key, provider preference, body measurements

Supporting: `src/lib/wardrobe.functions.ts`, `outfits.functions.ts`, `uploads.functions.ts`, `tryon.functions.ts`; `src/components/wardrobe/*`, `tryon/*`, `layout/*`; `src/styles.css` design system; `README.md` with setup + env vars.

### Acceptance criteria
Upload a body photo and a garment; both land in R2; item metadata saved; browse/search/filter the wardrobe; build and save outfits; launch a try-on job and watch it move queued → running → succeeded with a rendered result; provider fallback works; responsive; lint, typecheck and build pass.

### Not in Phase 1
Sign-in UI, AI garment tagging, stylist chat, retail import, payments, 3D avatar, sharing.

## Blockers — need from you

1. **Cloudflare R2 credentials**: create a bucket at dash.cloudflare.com → R2 and an API token with Object Read & Write. I'll request `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` securely when I reach the upload step.
   - Alternative if you'd rather not set that up now: ship on Supabase Storage (1GB free) behind the same interface and swap to R2 later with no app-code change.
2. **Hugging Face token** (optional but recommended) — a free read token makes Spaces calls far more reliable than anonymous ones.
3. **OpenAI key** — not needed from you; each user pastes their own in Settings.

## Phase 2 (after Phase 1 approval)
Email/Google sign-in layered onto the anonymous sessions; AI garment tagging and auto-categorisation; stylist chat; outfit recommendations.

I'll stop and report after Phase 1 before starting Phase 2.
