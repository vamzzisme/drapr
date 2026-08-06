# Drapr — Roadmap

## Shipped

**Phase 1 — Foundation**
- Anonymous, cookie-backed closets; nothing gated behind sign-in
- Garment CRUD with photos, categories, seasons, occasions, favourites
- Body photos with a primary shot
- Outfits ("Looks")
- Try-on job pipeline with an engine fallback chain
- Private storage with signed URLs and client-side image compression
- Editorial design system (Bodoni Moda / Space Grotesk / JetBrains Mono)

**Phase 2 — Accounts & AI**
- Email + password and Google sign-in
- Anonymous closet claiming on first sign-in
- Profiles: display name, portrait, measurements
- AI auto-tagging of garments from a photo
- Generative try-on (Gemini image model) replacing the mock composite

**Phase 3a — Fitting room polish**
- Deletable results (row + stored image)
- Grainy dot-field generation animation
- Save results, and save a result as a look
- Downloadable results
- In-app feedback (bug / feature / design / other)
- App renamed to Drapr; nav text-roll hover

**Phase 3b — Type system + mobile**
- Centralised type scale (`--text-display-*`, `--text-body-*`, `--text-micro*`) in
  `src/styles.css`; every component now uses tokens instead of ad-hoc sizes
- New `.copy` / `.copy-lg` / `.copy-sm` / `.ui-label` utilities; `.display` is family-only
- Mobile nav drawer below `md`, full-width primary buttons, scrollable filter chips,
  touch-visible card actions, phone-width dialogs
- Every route verified at 390px with no horizontal overflow

## Next

- **Cloudflare R2 storage.** The abstraction already exists in `storage.server.ts`;
  it needs Account ID, Access Key ID, Secret Access Key, bucket name and public bucket
  URL, stored as project secrets.
- **Outfit-level try-on** — render a whole look, not a single garment.
- **AI stylist suggestions** — outfit recommendations from wardrobe + measurements + occasion.

## Considered, not scheduled

- Sharing a look by public link
- Wardrobe analytics (cost per wear, neglected pieces)
- Calendar of worn outfits
- Feedback triage view inside the app
