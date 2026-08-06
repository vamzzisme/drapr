# AI Virtual Try-On & Digital Wardrobe — Phase 1 Plan

## Repository audit (verified)

- Stack: TanStack Start v1 (React 19, Vite, TypeScript), TanStack Router file routes, TanStack Query, Tailwind v4, full shadcn/Radix UI kit, zod + react-hook-form, sonner.
- `src/routes/` contains only `__root.tsx` and a placeholder `index.tsx` (blank-app SVG). `src/lib/` has only error/util helpers. `src/components/` has only `ui/`.
- No database, auth, storage, env config, or tests exist yet.
- Not Next.js. Prisma/Clerk/Vercel are not usable here; TanStack Start + Lovable Cloud (Supabase under the hood) is the supported path.

## Your stated choices, mapped to this stack

| Concern | Your choice | How it's done here |
|---|---|---|
| Database + Auth | Supabase | Enable Lovable Cloud — it provisions a Supabase Postgres + Auth project. Free tier: 500MB DB, unlimited auth users. |
| Image storage | Cloudflare R2 | R2 free tier: 10GB storage, zero egress. Accessed server-side via S3-compatible API from `createServerFn`; images served through short-lived presigned URLs. Needs your R2 credentials (below). |
| Try-on inference | Hugging Face Spaces free tier | Provider abstraction with an HF Spaces provider (IDM-VTON / OOTDiffusion via `@gradio/client`). Free but queued and slow. |
| Fallback | User's own OpenAI key | A "bring your own key" provider: user pastes their OpenAI key in Settings, stored encrypted, used for garment tagging and image-edit-based try-on. |

All four are wired behind one interface so switching is an env/setting change, not a rewrite.

### Honest caveat on the OpenAI fallback

GPT image editing is excellent at garment tagging and at "styled look" renders, but it is not a garment-preserving try-on model — the reproduced garment will be a close likeness, not pixel-accurate. HF Spaces (IDM-VTON) preserves the actual garment better but is queued and can fail under load. The provider layer lets a job fall back HF → OpenAI → mock automatically.

## Phase 1 scope (foundation + wardrobe MVP) — no try-on yet

### Backend
1. Enable Lovable Cloud (Supabase).
2. One migration creating: `profiles`, `body_profiles`, `consents`, `wardrobe_items`, `garment_images`, `tags`, `item_tags`, `outfits`, `outfit_items`, `user_api_keys` (encrypted BYO OpenAI key), `tryon_jobs` (table only, unused in Phase 1).
   - Enums: category (tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery, watches, accessories), season, occasion, job status.
   - Every table: explicit GRANTs, RLS enabled, owner-scoped policies on `auth.uid()`. Body photos and measurements are private by default.
   - Trigger auto-creates a profile on signup.
   - Literal INSERTs seeding a small demo wardrobe so the app is usable immediately.
3. R2 integration: `src/lib/r2.server.ts` wrapping the S3 API (put, delete, presigned GET). Uploads go through a server function that validates MIME/size, so R2 keys never reach the browser. Client-side compression to ~200KB before upload.

### Frontend
- `src/routes/index.tsx` — rewritten landing page with sign-in CTA (replaces placeholder)
- `src/routes/auth.tsx` — email/password + Google
- `src/routes/_authenticated/route.tsx` — auth gate
- `src/routes/_authenticated/dashboard.tsx`
- `src/routes/_authenticated/wardrobe.tsx` — grid, search, category/season/colour filters
- `src/routes/_authenticated/wardrobe.$itemId.tsx` — detail, edit, delete
- `src/routes/_authenticated/outfits.tsx` and `outfits.$outfitId.tsx` — composer, save, favourite
- `src/routes/_authenticated/settings.tsx` — profile, body profile, privacy consent, BYO OpenAI key field
- `src/lib/wardrobe.functions.ts`, `src/lib/outfits.functions.ts`, `src/lib/uploads.functions.ts`
- `src/components/wardrobe/*`, `src/components/layout/*`
- `src/styles.css` — editorial fashion design system, semantic tokens only (no hardcoded colours)
- `README.md` — local setup, env vars, R2 bucket setup steps

### Acceptance criteria
Sign up/in works; upload a garment photo with metadata; browse, search, filter; create/edit/delete outfits; favourite items; body profile + consent saved; responsive mobile and desktop; lint, typecheck and build pass.

### Explicitly not in Phase 1
Try-on execution, AI tagging, stylist chat, retail import, payments, 3D avatar, social sharing.

## Blockers — need from you before I start

1. **Confirm the stack substitution**: TanStack Start + Lovable Cloud instead of Next.js/Prisma/Clerk.
2. **Cloudflare R2 credentials** — create a bucket at dash.cloudflare.com → R2, then an API token with Object Read & Write. I'll request these securely when Phase 1 reaches the upload step: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`.
   - If you'd rather not set up R2 now, I can ship Phase 1 on Supabase Storage (1GB free) behind the same storage interface and switch to R2 in Phase 2 with no app-code change. Tell me which you prefer.
3. No OpenAI or Hugging Face key is needed for Phase 1.

## Phase 2 (proposed, after Phase 1 approval)
AI garment tagging; try-on provider abstraction (`mock` | `hf-spaces` | `openai-byok`); async `tryon_jobs` with polling status UI and automatic provider fallback; first real try-on run end to end.

I will stop and report after Phase 1 before touching Phase 2.
