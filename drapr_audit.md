# Drapr — Design, UX, Development & Privacy Audit

_Audited 2026-10-03 against the current `main`. Every finding below was checked in the code. Each has an ID so it can be picked up one at a time._

---

## 1. Copy

| ID | Finding | Where | Fix |
|---|---|---|---|
| C1 | Spaced hyphens (`" - "`) used as mid-sentence dashes in about 40 user-facing strings | e.g. [terms.tsx:60](src/routes/terms.tsx#L60), [privacy.tsx:173-179](src/routes/privacy.tsx#L173-L179), [rate-outfit.tsx:162](src/components/atelier/rate-outfit.tsx#L162), plus server error toasts like [ai-chat.server.ts:73](src/lib/ai-chat.server.ts#L73) | Split into sentences, or use a colon or comma |
| C5 | drape / render / try-on all used for the same thing; the tab says "Try on", the page says "Fitting Room" | [studio.tsx](src/routes/_authenticated/studio.tsx), [try-on.tsx](src/routes/_authenticated/try-on.tsx), [looks.tsx:134](src/routes/_authenticated/looks.tsx#L134) | One verb for the action, one noun for the result |

---

## 2. Ratings by Silo

### 2.1 Visual Design — **8.5 / 10**
- **V1** The landing hero is a greyscale photo, so it doesn't show a try-on result ([index.tsx:172](src/routes/index.tsx#L172)).
- **V2** The boot curtain holds at least 900ms plus a 720ms exit on first visit ([boot-curtain.tsx:15](src/components/atelier/boot-curtain.tsx#L15)).

### 2.2 UI/UX Design — **7.5 / 10**
- **UX1** The Fitting Room puts the body strip, two layer rails, accessories, the stylist check, the run button, the results grid, a mobile sheet and two dialogs on one page ([try-on.tsx](src/routes/_authenticated/try-on.tsx)).
- **UX3** `/stats` redirects to Home ("Stats now live on Home", [stats.tsx:3](src/routes/_authenticated/stats.tsx#L3)), but Home has no stats, and pricing still sells "Wardrobe stats" ([pricing.tsx:32](src/routes/pricing.tsx#L32)).
- **UX4** "Studio Mock", a test engine that returns a flat "PREVIEW COMPOSITE" overlay, is selectable in Settings ([settings.tsx:54](src/routes/_authenticated/settings.tsx#L54)).
- **UX5** Instant Try-On only lives on `/`, so signed-in users never see it ([index.tsx:202](src/routes/index.tsx#L202)).
- **UX6** Body shots are managed from a small avatar strip with a "+" dialog.
- **UX7** No undo after delete. Revoking an extension token has no confirmation ([extension-tokens.tsx:86](src/components/atelier/extension-tokens.tsx#L86)).

### 2.3 Content / Copywriting — **7.5 / 10**
See section 1.

### 2.4 Architecture / Code Quality — **8.5 / 10**
Strengths: a sharp server/client boundary, Zod at the boundaries, a storage abstraction, generated thumbnails, and `ponytail:` markers on known shortcuts.
- **A1** `try-on.tsx` is **998 lines**.
- **A2** Only `look.$slug` has a route error boundary. Signed-in routes fall through to the full-screen root error page and lose the site chrome.
- **A3** The boot curtain is 287 lines: 120ms polling, image scanning and font waits.

### 2.5 Accessibility — **7.0 / 10**
- **AX1** 22 of 25 `<Label>`s have no `htmlFor`, e.g. [auth.tsx:162](src/routes/auth.tsx#L162) and [settings.tsx:188](src/routes/_authenticated/settings.tsx#L188).
- **AX2** No skip-to-content link, though `<main tabIndex=-1>` already exists ([site-chrome.tsx](src/components/atelier/site-chrome.tsx)).
- **AX3** The footer marquee has no pause control and no reduced-motion rule, and isn't `aria-hidden`, so it's read twice ([styles.css:417](src/styles.css#L417), [site-chrome.tsx:500](src/components/atelier/site-chrome.tsx#L500)). `reveal` and `rise` also ignore reduced motion.
- **AX4** The boot curtain swallows every keydown, Tab included ([boot-curtain.tsx:198](src/components/atelier/boot-curtain.tsx#L198)).
- **AX5** `user-select: none` is on `body`, and the `.selectable` opt-out isn't used anywhere ([styles.css:571](src/styles.css#L571)).
- **AX6** Raw `<select>`s use browser styling ([garment-dialog.tsx:545](src/components/atelier/garment-dialog.tsx#L545), [settings.tsx:107](src/routes/_authenticated/settings.tsx#L107)).
- **AX7** The auth page renders two `<h1>`s, swapped by breakpoint ([auth.tsx:120](src/routes/auth.tsx#L120), [:130](src/routes/auth.tsx#L130)).

### 2.6 Performance — **7.0 / 10**
Strengths: client-side compression, 480px thumbnails, background removal lazy-loaded and off by default.
- **PF1** **4 font families**: Boska with 8 styles from Fontshare, plus Bodoni Moda (used only for the "DRAPR." wordmark), Outfit and Familjen Grotesk from Google ([__root.tsx:106-117](src/routes/__root.tsx#L106-L117)).
- **PF2** No `srcSet`, and full images load in small slots ([try-on.tsx:951](src/routes/_authenticated/try-on.tsx#L951), [look.$slug.tsx:122](src/routes/look.$slug.tsx#L122)).
- **PF3** The boot curtain blocks input, with 6–8s ceilings ([boot-curtain.tsx:106-146](src/components/atelier/boot-curtain.tsx#L106-L146)).

### 2.7 SEO — **9 / 10**
- Dynamic `sitemap.xml` and `robots.txt` (with the `Sitemap:` line and the signed-in app disallowed), built for whichever host serves them (`src/routes/sitemap[.]xml.ts`, `src/routes/robots[.]txt.ts`).
- Canonical links, `og:url` and a default 1200×630 preview card ([api/og/site.tsx](src/routes/api/og/site.tsx)) on every public page, via [seo.ts](src/lib/seo.ts). `WebApplication` JSON-LD on the landing page.
- **S5** Only the landing page has structured data; FAQ content on `/` could also carry `FAQPage` JSON-LD.

### 2.8 Mobile Experience — **7.5 / 10**
- **M1** About 8rem of fixed chrome in the Fitting Room: the stage sheet plus the tab bar.
- **M2** The Fitting Room is a very long scroll.
- **M3** No haptics on save/delete (`navigator.vibrate`).

---

## 3. Privacy — **6.5 / 10**

Drapr holds full-body and face photos, measurements, AI-inferred colouring, face shape and build, outfit-rating photos and chats.

### 🔴 High

| ID | Finding | Evidence | Suggested fix |
|---|---|---|---|
| P6 | **Deleted data that stays behind:** <br>• replacing a garment photo never removes the old file and thumbnail; <br>• outfit ratings and their photos can't be deleted at all; <br>• deleting a chat keeps its ratings; <br>• "Visualise on me" copies the rated photo into a body shot; <br>• deleting a body photo keeps the renders made from it; <br>• lists stop at 24 try-ons, 100 chats and 80 messages, so older items can't be reached to delete | [wardrobe.server.ts:297-352](src/lib/wardrobe.server.ts#L297-L352), [stylist-chat.server.ts](src/lib/stylist-chat.server.ts), [rate-outfit.tsx:49](src/components/atelier/rate-outfit.tsx#L49), [tryon.server.ts:262](src/lib/tryon.server.ts#L262) | Remove old files on replace; rating delete; cascade deletes; bulk delete in Settings |

### 🟠 Medium

| ID | Finding | Evidence | Suggested fix |
|---|---|---|---|
| P7 | AI keys are stored in plaintext, and the `"ai keys own"` RLS policy lets the signed-in browser read them back, though the policy says they're never sent back | [20260806192710_*.sql:4-7](supabase/migrations/20260806192710_182ab98b-af4c-41bd-83de-71a8aee27dc9.sql#L4-L7) | Encrypt at rest; drop the authenticated policy |
| P8 | The link preview card is CDN-cached for 24h, so it outlives a revoked share | [api/og/look.$slug.tsx:252](src/routes/api/og/look.$slug.tsx#L252) | `s-maxage=300` plus a version in the URL |
| P9 | Live shared looks can be indexed by search engines: `noindex` is only set on unavailable looks, and `robots.txt` doesn't block `/look/` | [look.$slug.tsx:18](src/routes/look.$slug.tsx#L18), `src/routes/robots[.]txt.ts` | `noindex` on all `/look/*`; `Disallow: /look/` |
| P10 | `?debug=1` on the preview endpoint is public and reveals storage hosts and paths | [api/og/look.$slug.tsx:243](src/routes/api/og/look.$slug.tsx#L243) | Admin-only |
| P12 | The face shape, build and body-shape read runs automatically, with no way to opt out. A new report row is added each time | [style-notes.tsx:23](src/components/atelier/style-notes.tsx#L23), [stylist.server.ts:73-76](src/lib/stylist.server.ts#L73-L76) | Opt-in toggle, "forget my read" button, one row per closet |
| P13 | Measurements (height, weight, chest, waist, hips) always go to try-on engines (now disclosed in the policy) | [providers.server.ts:33-44](src/lib/tryon/providers.server.ts#L33-L44) | Opt-in toggle |
| P14 | Guest Instant Try-On has no provider notice or privacy link | [instant-tryon.tsx](src/components/atelier/instant-tryon.tsx) | One line under the upload |
| P15 | Engine-failure reports write the user's email into the feedback inbox, and the owner's email is hard-coded | [feedback.server.ts:32](src/lib/feedback.server.ts#L32), [:57](src/lib/feedback.server.ts#L57) | Store `user_id`; env var for the owner email |
| P16 | No data export | n/a | "Download my data" |
| P17 | No retention: guest closets last a year via the cookie and are never purged; unsaved extension renders and failed jobs pile up | [closet.server.ts:19](src/lib/closet.server.ts#L19) | Scheduled purge, with the periods stated in the policy |
| P18 | The extension asks for `https://*/*` plus a content script on every page, even though `activeTab` + `scripting` are enough | [extension/manifest.json:6-18](extension/manifest.json) | Inject on click only |

### 🟡 Low

| ID | Finding | Suggested fix |
|---|---|---|
| P19 | EXIF/GPS is only stripped in the browser, so a direct server call stores the original ([storage.server.ts](src/lib/storage.server.ts)) | Re-encode on the server (photon is already a dependency) |
| P21 | Fonts load from Google and Fontshare, which sends visitor IPs to third parties | Self-host the fonts |
| P22 | Sign-out leaves the fitting-room selections in localStorage, which matters on shared devices | Clear `drapr.*` keys on sign-out |
| P23 | The only contact channel is the feedback dialog | Add a contact email to the policy |

**Already solid:**
- Signed URLs only; no public storage URLs.
- Deleting a garment, body photo, try-on or chat removes its files.
- The guest cookie is sealed, httpOnly and Secure.
- RLS on every table.
- Extension tokens are stored hashed.
- Browser uploads are re-encoded, which strips EXIF.
- Background removal runs on-device.
- No analytics or trackers.
- The feedback inbox is admin-only.
- Share pages never show measurements or email. The try-on photo and the owner's name are opt-in per share, and new accounts never get the email username as a display name.
- Nothing fails while any engine works: own key first, then the free Spaces and Drapr's keys. When a user's own key fails, they're told in Settings, the Stylist and the Fitting Room, with links to get a new key. The policy explains the fallback order.
- Account deletion in Settings removes every file and row, plus the sign-in itself.

---

## 3.5 Summary Scorecard

| Silo | Score |
|---|---|
| Visual Design | **8.5** |
| UI/UX Design | **7.5** |
| Content / Copy | **7.5** |
| Architecture / Code | **8.5** |
| Accessibility | **7.0** |
| Performance | **7.0** |
| SEO | **9.0** |
| Mobile | **7.5** |
| Privacy | **6.5** |
| **Overall** | **7.7** |

> [!IMPORTANT]
> Highest impact next: **P6** (deleted data that stays behind), **P7** (AI keys readable from the browser), **P8–P10** (share-link preview cache, indexing, public debug endpoint), then **P12–P13** (make the appearance read and measurements opt-in).

---

## 4. Suggested Ideas, Changes & Features

_Open ideas, not yet built._

### 🎨 Design Improvements (Medium Effort)

1. **Simplify the Fitting Room.** Split into two views: "Pick your outfit" (rails) and "Results gallery" — or use a step-by-step wizard instead of showing everything at once
2. **Hero image should show a before/after try-on render**, not a static grayscale editorial photo. Show the product doing its thing
3. **Animate page transitions.** The `reveal` and `rise` animations exist but aren't used between route changes. ViewTransition API or a simple crossfade would feel premium

### 🚀 Feature Ideas (Higher Effort)

4. **Social sharing of try-on results.** Share a rendered look to Instagram Stories, WhatsApp, etc. with a branded Drapr watermark
5. **Outfit calendar.** Let users plan outfits for the week ahead. Each day shows a look card. This is the #1 feature fashion apps compete on
6. **"Shop my closet" marketplace.** Users can list pieces they want to sell/swap. Each listing links to the garment's try-on renders so buyers can see how it looks on a real person
7. **Weather-aware outfit suggestions.** Integrate a weather API and suggest looks from the user's wardrobe based on today's forecast + the occasion they select
8. **Garment wear tracking.** Let users log when they actually wore a piece (not just rendered it). This feeds into cost-per-wear analytics and "you haven't worn this in 3 months" nudges
9. **Multi-person try-on.** Upload photos of friends/family → see how a garment looks on different body types before gifting
10. **Brand colour matching.** When a user adds a garment, suggest complementary pieces from online retailers that match their existing colour palette — with affiliate links as a monetisation path
11. **AI style quiz.** A quick 5-question quiz on first launch that determines the user's style archetype (minimalist, streetwear, classic, etc.) and personalises the stylist recommendations
12. **Drag-and-drop outfit builder.** Instead of checkboxes and rails, let users literally drag garment thumbnails onto a mannequin / body outline to compose looks visually
13. **Seasonal wardrobe rotation reminders.** "Summer's coming — here are 8 winter pieces you should store" with a one-tap "archive" action
14. **Cost-per-wear dashboard.** If price data exists, show which pieces have the lowest cost-per-render (proxy for cost-per-wear), nudging users toward value-driven purchasing
15. **Collaborative looks.** Let two users combine their wardrobes to style outfits together — useful for couples or friends planning matching outfits for events

