# Drapr — Design, UX, Development & Privacy Audit

_Audited 2026-10-05 against the current working tree. Every finding below was checked in the code. Each has an ID so it can be picked up one at a time._

---

## 1. Copy

Copy is clean: no dash habit (sentences are split or use a colon), one vocabulary for the core action ("drape" for the action, "fit" for the result), "wardrobe" instead of "rail", one name for the try-on page ("Try on") everywhere, real-example placeholders, and plain error messages that say what to do next. No open findings.

---

## 2. Ratings by Silo

### 2.1 Visual Design — **9 / 10**
Strengths: the landing hero is a real before/after try-on (a body shot and the render Drapr made from it) on a draggable slider ([before-after.tsx](src/components/atelier/before-after.tsx)); one editorial system (Boska display, Outfit UI, Bodoni wordmark, lime accent) carried into the link-preview cards, which use the navbar wordmark and put a "DRAPR." mark on shared try-ons; colour swatches beside every named shade; page changes cross-fade with the header and tab bar held still. No open findings.

### 2.2 UI/UX Design — **8.5 / 10**
Strengths: an outfit is top, bottom, an outer layer (jacket or coat over the top) and any number of accessories; on the free engine the clothes drape on the server and the outer layer and accessories are added by an in-browser Qwen edit pass, and any piece that couldn't be added is named on the result ("Not draped: …", with "Add them" to retry); Try on is split into Pick and Results tabs (kept in the URL, so Back and links from Home work); single deletes of pieces, looks, try-ons and chats hide at once with a 5-second Undo (sent straight away if the page is hidden, so a closed tab never loses it), while destructive cascades (body photos, bulk deletes, the account) still confirm; "Ask the stylist" turns any try-on into a chat about it; the stylist can dress you for today's weather; Settings gathers export, bulk delete and the 30-day try-on clean-up; Terms and Privacy are reachable from the sign-in form and the desktop account menu.
- **UX6** Body shots are managed from a small avatar strip with a "+" dialog on Try on ([try-on-parts.tsx](src/components/atelier/try-on-parts.tsx) `BodyShotsDialog`); there is no fuller place to review them.

### 2.3 Content / Copywriting — **9 / 10**
See section 1.

### 2.4 Architecture / Code Quality — **9 / 10**
Strengths: a sharp server/client boundary, Zod at the boundaries, a storage abstraction with one server-side reader for stored images (`storedDataUrl`, so no browser code fetches storage links), generated thumbnails, `ponytail:` markers on known shortcuts, an in-chrome error boundary for every signed-in route, retention in one place ([retention.server.ts](src/lib/retention.server.ts)) behind a secret-guarded cron route, and the Try on page's stage, stage bar, result card and body-shot dialog in [try-on-parts.tsx](src/components/atelier/try-on-parts.tsx). Unit tests (`bun run test`, [tests/unit](tests/unit)) run the retention purge and delete cascades against an in-memory database, plus the undo window and colour/matching helpers; CI runs them with the typecheck on every push ([checks.yml](.github/workflows/checks.yml)).
- **A7** The in-browser edit pass ([edit-pass.ts](src/lib/edit-pass.ts)) depends on a hobbyist's public Space that forces a style adapter on every call, and on each visitor's free ZeroGPU allowance (about 2 minutes a day, roughly 3-6 passes). Fix: host a plain copy of the Space and point `VITE_EDIT_SPACE_HOST` at it.
- **A8** After the edit pass adds pieces, the stored fit note and rating still describe the clothes-only render ([tryon.server.ts](src/lib/tryon.server.ts) `saveEditPass` doesn't re-run `writeFitNote`).
- **A6** The tests' in-memory database ([fake-db.ts](tests/unit/fake-db.ts)) mimics the query builder, not Postgres: row-level security, foreign-key cascades and the `get_shared_look` function are still only exercised in production.

### 2.5 Accessibility — **8.5 / 10**
Strengths: every form label is linked to its control, a skip-to-content link, Pick/Results are a real `tablist`, the before/after slider is a native range input (keyboard and screen reader), page transitions and other animations stop for reduced motion, the footer ticker can be paused and is hidden from screen readers, text is selectable everywhere, and dialogs never exceed the screen, with the close button pinned.
- **AX8** No automated accessibility check (axe / Lighthouse) runs anywhere. The snapshot script checks phone layout (no sideways scroll, dialogs fit with a visible close button) but not accessibility.

### 2.6 Performance — **8 / 10**
Strengths: client-side compression, the landing hero pair at 768×1024 JPEG (~100 KB each), a boot curtain driven by two browser signals with a 2.5s ceiling, 480px thumbnails in grids, background removal lazy-loaded and off by default, fonts self-hosted and trimmed (two faces preloaded, the Bodoni wordmark file holds only "DRAPR."), and preview images cached at the edge for 5 minutes.
- **PF4** No `srcSet` anywhere: large slots (hero, lightbox, shared-look hero) always load the full image.
- **PF6** Each stylist message without a new photo re-sends the chat's latest image to the model ([stylist-chat.server.ts](src/lib/stylist-chat.server.ts) `inlineStored`), a storage fetch plus a base64 upload every turn. Follow-ups need it, but it adds latency and cost to long chats.

### 2.7 SEO — **9 / 10**
- Dynamic `sitemap.xml` and `robots.txt` built for whichever host serves them; shared looks stay crawlable for link previews but carry `noindex`.
- Canonical links, `og:url` and a versioned 1200×630 preview card on every public page, via [seo.ts](src/lib/seo.ts). `WebApplication` JSON-LD on the landing page.
- **S5** The landing page's FAQ ([index.tsx:61](src/routes/index.tsx#L61)) has no `FAQPage` JSON-LD.

### 2.8 Mobile Experience — **9 / 10**
Strengths: Pick/Results tabs keep Try on short; the stage bar appears only once something is picked and carries the Drape button; result cards fit one row of actions; the stylist's chat list scrolls sideways inside the screen; dialogs fit any phone; haptic taps on key actions (Android). The snapshot script fails any phone page that scrolls sideways.
- No open findings.

---

## 3. Privacy — **8 / 10**

Drapr holds full-body and face photos, measurements, AI-inferred colouring, face shape and build, outfit-rating photos and chats.

### 🟠 Medium

| ID | Finding | Evidence | Suggested fix |
|---|---|---|---|
| P12 | The colouring, face-shape and build read runs on its own from the profile, the Stylist and every body-shot change, with no way to opt out or erase it. Each "Refresh my notes" adds another report row | [style-notes.tsx:20](src/components/atelier/style-notes.tsx#L20), [stylist.tsx:58](src/routes/_authenticated/stylist.tsx#L58), [stylist.server.ts:75](src/lib/stylist.server.ts#L75) | Opt-in toggle, a "Forget my read" button, one row per closet |
| P13 | Saved measurements (height, weight, chest, waist, hips) always go to the try-on engines (disclosed in the policy) | [providers.server.ts:33-48](src/lib/tryon/providers.server.ts#L33-L48), [tryon.server.ts:158](src/lib/tryon.server.ts#L158) | Opt-in toggle |

### 🟡 Low

| ID | Finding | Suggested fix |
|---|---|---|
| P19 | EXIF/GPS is only stripped in the browser; `storeImageWithThumb` stores whatever bytes it is given, so a direct server call keeps the original ([wardrobe.server.ts](src/lib/wardrobe.server.ts)) | Re-encode on the server (photon is already a dependency) |
| P22 | Neither sign-out path ([site-chrome.tsx:245](src/components/atelier/site-chrome.tsx#L245), [account.tsx:124](src/routes/_authenticated/account.tsx#L124)) clears the `drapr.*` localStorage keys; only account deletion does. On a shared device the next person sees the last fitting-room picks | One shared sign-out that clears `drapr.*` |

**Already solid:**
- Signed URLs only; no public storage URLs. Shared pages show only the render the owner pinned, never a fallback.
- Deleting removes files too: replaced garment photos, body photos with every try-on made from them, chats with their ratings and photos.
- Settings: "Download my data" (JSON with photo links, never AI keys), delete all try-ons, delete all chats and ratings, and an opt-in 30-day clean-up of unsaved try-ons (off by default).
- Daily retention purge: failed try-ons after 7 days, idle guest closets after 30, engine error logs after 30, all stated in the policy.
- Shared looks: `noindex`, preview card cached for 5 minutes so a revoked share drops out, preview debug endpoint admin-only.
- The extension reads a tab only when its icon is clicked (`activeTab`), with no access to other sites.
- Fonts are self-hosted, so visitors' browsers call no font CDN. Weather location goes straight from the browser to Open-Meteo and never reaches Drapr.
- Engine failure reports name the user by account ID only; the owner inbox address is an env var.
- The guest try-on names its AI providers and links the policy; its photos are never stored.
- The guest cookie is sealed, httpOnly and Secure. RLS on every table. Extension tokens are stored hashed.
- Users' AI keys are encrypted at rest (AES-256-GCM); stored photos rely on Supabase Storage / R2 at-rest encryption.
- No analytics or trackers. Background removal runs on-device.
- Account deletion in Settings removes every file and row, plus the sign-in itself.
- The policy lists a contact email and explains the AI fallback order.

---

## 3.5 Summary Scorecard

| Silo | Score |
|---|---|
| Visual Design | **9.0** |
| UI/UX Design | **8.5** |
| Content / Copy | **9.0** |
| Architecture / Code | **9.0** |
| Accessibility | **8.5** |
| Performance | **8.0** |
| SEO | **9.0** |
| Mobile | **9.0** |
| Privacy | **8.0** |
| **Overall** | **8.7** |

> [!IMPORTANT]
> Highest impact next: **P12–P13** (make the appearance read and measurements opt-in), then **P22** and **P19**.

---

## 4. Suggested Ideas, Changes & Features

_Open ideas, not yet built._

1. **Outfit calendar.** Plan outfits for the week ahead, one look card per day. The feature fashion apps compete on most.
2. **"Shop my closet" marketplace.** List pieces to sell or swap; each listing links to the piece's try-on renders so buyers see it worn.
3. **Garment wear tracking.** Log when a piece was actually worn, not just rendered. Feeds cost-per-wear and "not worn in 3 months" nudges.
4. **Multi-person try-on.** Drape a piece on photos of friends or family before gifting.
5. **AI style quiz.** A 5-question quiz on first launch that sets a style archetype and personalises the stylist.
6. **Drag-and-drop outfit builder.** Drag garment thumbnails onto a body outline instead of picking from rails.
7. **Seasonal rotation reminders.** "Summer's coming: here are 8 winter pieces to store", with one-tap archive.
8. **Cost-per-wear dashboard.** Where prices exist, show which pieces earn their price (cost per render as a proxy).
9. **Collaborative looks.** Two users combine wardrobes to style matching outfits for an event.
10. **Affiliate shop links.** "Shop it" and palette pairings open plain Google Shopping searches ([colour-shades.ts](src/lib/colour-shades.ts) `shopUrl`); routing them through an affiliate network is a monetisation path.
