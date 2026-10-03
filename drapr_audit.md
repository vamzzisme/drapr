# Drapr — Design, UX, Development & Privacy Audit

_Audited 2026-10-04 against the current working tree. Every finding below was checked in the code. Each has an ID so it can be picked up one at a time._

---

## 1. Copy

Copy is clean: no dash habit (sentences are split or use a colon), one vocabulary for the core action ("drape" for the action, "fit" for the result), "wardrobe" instead of "rail", real-example placeholders, and plain error messages.

| ID | Finding | Where | Fix |
|---|---|---|---|
| C9 | The bottom tab says "Try on" while the page is titled "Fitting Room" | [site-chrome.tsx](src/components/atelier/site-chrome.tsx) `NAV` | Pick one name for both |

---

## 2. Ratings by Silo

### 2.1 Visual Design — **8.5 / 10**
- **V1** The landing hero is a greyscale photo, so it doesn't show a try-on result ([index.tsx:172](src/routes/index.tsx#L172)).

### 2.2 UI/UX Design — **7.5 / 10**
- **UX1** The Fitting Room puts the body strip, two layer rails, accessories, the stylist check, the run button, the results grid, a mobile sheet and two dialogs on one page ([try-on.tsx](src/routes/_authenticated/try-on.tsx)).
- **UX3** `/stats` redirects to Home ("Stats now live on Home", [stats.tsx:3](src/routes/_authenticated/stats.tsx#L3)), but Home has no stats, and pricing still sells "Wardrobe stats" ([pricing.tsx:32](src/routes/pricing.tsx#L32)).
- **UX4** "Studio Mock", a test engine that returns a flat "PREVIEW COMPOSITE" overlay, is selectable in Settings ([settings.tsx:54](src/routes/_authenticated/settings.tsx#L54)).
- **UX5** Instant Try-On only lives on `/`, so signed-in users never see it ([index.tsx:202](src/routes/index.tsx#L202)).
- **UX6** Body shots are managed from a small avatar strip with a "+" dialog.
- **UX7** No undo after delete. Revoking an extension token has no confirmation ([extension-tokens.tsx:86](src/components/atelier/extension-tokens.tsx#L86)).
- **UX8** The footer, with its marquee, shows only on the landing page and the signed-in Home. On phones, Privacy, Terms, Feedback and the social links now sit at the bottom of the menu. On desktop, other pages and the sign-up form still have no route to Privacy and Terms. Fix: a "By continuing you agree to the Terms and Privacy policy" line on the auth form, and both links in the desktop user menu.

### 2.3 Content / Copywriting — **8.5 / 10**
See section 1.

### 2.4 Architecture / Code Quality — **9 / 10**
Strengths: a sharp server/client boundary, Zod at the boundaries, a storage abstraction, generated thumbnails, `ponytail:` markers on known shortcuts, and an in-chrome error boundary for every signed-in route ([_authenticated/route.tsx](src/routes/_authenticated/route.tsx)).
- **A1** `try-on.tsx` is 864 lines after moving the garment pickers ([garment-rails.tsx](src/components/atelier/garment-rails.tsx)), fit details ([fit-details.tsx](src/components/atelier/fit-details.tsx)) and helpers ([tryon-format.ts](src/lib/tryon-format.ts)) out. The stage, results grid and body-shot dialog could follow.
- **A3** The boot curtain is still 280+ lines of signal-watching (120ms polling, image scanning, font waits) for what is now a sub-second screen.

### 2.5 Accessibility — **8.5 / 10**
Strengths: every form label is linked to its control, a skip-to-content link, the footer ticker can be paused (and stops for reduced motion and on hover) and is hidden from screen readers, `reveal` / `rise` respect reduced motion, the boot curtain no longer swallows keys, text is selectable everywhere (only controls are `user-select: none`), and selects are styled to match inputs.
- **AX8** No automated a11y check (axe / Lighthouse) runs anywhere, so regressions go unnoticed.

### 2.6 Performance — **8 / 10**
Strengths: client-side compression, 480px thumbnails used in grids, try-on piece tiles and shared-look tiles (signed in parallel), background removal lazy-loaded and off by default, fonts trimmed (Boska to 4 styles, no Familjen italics, Outfit 400–600, the Bodoni wordmark loaded as just the glyphs "DRAPR."), and the boot curtain capped at 2.5–3.5s per stage with a 400ms minimum.
- **PF4** No `srcSet`: large slots (hero, lightbox) always load the original.
- **PF5** Fonts still come from two third-party CDNs; self-hosting would remove two connections (also privacy P21).

### 2.7 SEO — **9 / 10**
- Dynamic `sitemap.xml` and `robots.txt` (with the `Sitemap:` line and the signed-in app disallowed), built for whichever host serves them (`src/routes/sitemap[.]xml.ts`, `src/routes/robots[.]txt.ts`).
- Canonical links, `og:url` and a default 1200×630 preview card ([api/og/site.tsx](src/routes/api/og/site.tsx)) on every public page, via [seo.ts](src/lib/seo.ts). `WebApplication` JSON-LD on the landing page.
- **S5** Only the landing page has structured data; FAQ content on `/` could also carry `FAQPage` JSON-LD.

### 2.8 Mobile Experience — **8.5 / 10**
- The Fitting Room's mobile stage bar only appears once something is picked or rendering, is slimmer, and carries the Run button, so the outfit never needs a scroll back up. Accessories swipe in a row like the layer rails.
- Haptic taps on run, render done, save, favourite and delete (Android; iOS Safari ignores vibration).
- **M4** The Fitting Room is still one long page on phones (outfit picker, then results). A two-tab split (Pick / Results) would shorten it.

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
- Users' AI keys are encrypted at rest (AES-256-GCM, `KEY_ENCRYPTION_SECRET`); older plaintext keys are sealed the first time they're read. Stored photos rely on Supabase Storage / R2 at-rest encryption.

---

## 3.5 Summary Scorecard

| Silo | Score |
|---|---|
| Visual Design | **8.5** |
| UI/UX Design | **7.5** |
| Content / Copy | **8.5** |
| Architecture / Code | **9.0** |
| Accessibility | **8.5** |
| Performance | **8.0** |
| SEO | **9.0** |
| Mobile | **8.5** |
| Privacy | **6.5** |
| **Overall** | **8.2** |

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

