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

**Phase 3.1 — Craft pass**
- `RestyleCanvas` sand-dissolve: particle field that scatters and re-forms while a
  render is in flight; used on the try-on results and the upload field
- Save and bookmark merged into a single save action across try-on results
- Tooltips on every icon-only control via `IconAction`
- Acid-green status dot on the hero and in the footer
- Toasts moved to top-center with sharp charcoal styling
- Editorial hero: grainy licence-safe model imagery beside the headline; arrivals moved
  out of the hero
- Looks rebuilt as a bento grid — the body shot anchors the block, garments tile around it
- Client-side background removal for garments (`@huggingface/transformers`, lazy-loaded,
  no tokens, image never leaves the browser) with a toggle in Settings
- Settings engine picker simplified to a plain select
- Skeleton loaders on wardrobe, looks, try-on results, account and the admin dashboard
- Settings folded into the account page; `/settings` removed and the avatar reduced to a DP
- Background removal now off by default
- Public `/privacy` and `/pricing` pages, linked from the footer index only
- Footer carries the developer sign-off `@vxmz`
- Scroll locked while the route loader and boot curtain are up
- Key sections show when the AI keys were last saved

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

## Phase 3.2 — Link import & stylist (shipped)

- **Import from link** — paste a product URL in the piece dialog; Drapr reads the
  page image and title, then auto-tags it into the wardrobe.
- **Stylist** — a new `/stylist` page that reads your wardrobe plus measurements and
  returns a palette, pairings from pieces you already own, and a short shopping list.

## Phase 3.3 — Continuity & accessibility (shipped)

- Fitting room selections are stored on the closet (`fitting_room_state`), so the staged
  body shot, top, bottom and accessories follow the account across devices; localStorage
  stays as the instant-paint cache.
- Mobile drawer is a proper modal dialog: focus trap, Esc to close, labelled controls,
  `aria-current` on the active link, and focus handed to the page content after a link tap
  or back to the Menu button when dismissed in place.
- Boot curtain progress is gated on real work — router resolution, in-flight queries and
  images that mount after first paint — with timeout ceilings so it can never stall.

## Phase 4 — item 1: Outfit-level try-on (shipped)

- Each saved look has a render action that sends every piece in the look (top, bottom and
  accessories, layered top-down) plus your primary body photo into one generative pass.
- The look card anchors on a render of that exact garment set when one exists, and shows a
  live "draping" state while the job runs.

## Phase 4 — item 2: Share a look (shipped)

- Any saved look can be given a public, unguessable link (`/look/<code>`). One tap copies it;
  a second control takes the link down again.
- The share page shows the rendered look, every piece with brand/colour, and needs no account.

## Phase 4 — item 3: Wardrobe stats (shipped)

- New Stats tab: pieces on the rail, looks composed, renders logged, and how much of the rail
  has actually been used.
- Category / season / occasion breakdowns, most-draped pieces, and a "still untouched" shelf.

## Phase 4 — item 4: Cloudflare R2 (pending)

Deferred to the end of the phase. Needs R2 account id, access key id, secret, bucket name.

## UX pass — item 2: Garment provenance and fit notes (shipped)

- Pieces carry optional shopping details: product link, retailer, price, currency, size, plus
  an owned / wishlist flag. Owned pieces leave them blank and never show an empty price slot.
- The link importer now reads price, currency, retailer and size from the product page
  (JSON-LD `offers` first, then product meta, then a visible price) and files the piece as
  wishlist. The source link lives in its own field instead of being appended to notes.
- Every rendered fit gets one AI note written once at render time and stored with the job:
  a line on the whole fit plus a line per piece — styling for owned pieces, worth-buying for
  wishlist pieces. Failure to write a note never fails the render.
- The result lightbox now lists every piece used with thumbnail, brand, colour, category,
  price / retailer / size when present, a "View product" link, and its note. Result cards
  show the piece count and a total only when something is priced.

## UX pass — item 3: Studio feed (shipped)

- The signed-in studio now opens on **Your recent drapes** instead of the raw rail.
- **Not tried yet** surfaces pieces with zero renders, favourites and newest first.
- **Suggested pairs** proposes top + bottom combinations never rendered, each with a
  one-tap "Drape this" that stages the pieces in the fitting room (`/try-on?pieces=…`).
- Sharing a look is a single action: one tap creates the link and copies it.
