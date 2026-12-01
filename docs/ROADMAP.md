# Drapr: Roadmap

_Refreshed 2026-11-20. Goal for this round: polish, then launch._

## What Drapr is today

- **Wardrobe**: pieces with photos, AI auto-tagging, import from a product link (price, retailer, size), owned or wishlist, colour swatches, optional in-browser background removal.
- **Try on**: Pick and Results tabs; an outfit is top, bottom, an outer layer and accessories. Engine chain: Drapr Studio (Gemini), Lovable AI, then the free Hugging Face Spaces; own Gemini/OpenAI keys go first when set. On the free engine, outer layers and accessories are added by an in-browser edit pass. Every render gets a fit note and a score.
- **Looks**: render a whole look, share it by a public link with a preview card.
- **Stylist**: palette and pairings from the wardrobe and measurements, weather-aware; chats, "Ask the stylist" from any try-on, outfit rating.
- **Studio, Stats**: recent drapes, untried pieces, suggested pairs; wardrobe breakdowns.
- **Account and privacy**: optional sign-in with closet claiming, data export, bulk deletes, account deletion, opt-in 30-day try-on clean-up, daily retention purge, encrypted AI keys, Undo on single deletes.
- **Public**: landing with one free guest render, PWA install, browser extension (MV3), privacy, terms, pricing. Cookie-free Umami analytics.
- **Infra**: TanStack Start on Vercel (https://drapr.vercel.app), Lovable Cloud (Supabase), R2 when its keys are set. CI runs the typecheck and unit tests.

## Plan: polish, then launch

Each item has its ID from [docs/notes/audit.md](notes/audit.md) where one exists.

1. **Privacy**
   - [x] P22: sign-out clears the fitting-room picks from the device
   - [x] P19: the server strips EXIF/GPS from every stored JPEG, PNG and WebP (`src/lib/strip-metadata.ts`)
   - [x] P12: the appearance read is opt-in in Settings; turning it off forgets it; one report per closet
   - [x] P13: measurements reach the try-on engines only when opted in
   - [x] Applied migration `20261120120000_privacy_opt_ins.sql` on Lovable Cloud; both switches verified on drapr.vercel.app
2. **Correctness and SEO**
   - [x] A8: the fit note and score are rewritten after the edit pass
   - [x] S5: `FAQPage` JSON-LD on the landing page
3. **Free engine reliability**
   - [ ] Check that R2 is configured on the production deploy (unverified)
   - [ ] A7: host our own copy of the edit Space and point `VITE_EDIT_SPACE_HOST` at it
4. **Performance and accessibility**
   - [ ] PF4: `srcSet` on the hero, lightbox and shared-look hero
   - [ ] PF6: stop re-sending the chat's latest image on every stylist turn
   - [ ] AX8: an automated accessibility check (axe) in CI
5. **Launch**
   - [ ] Verifier runs `vxmz-brain/projects/drapr/VERIFY.md` on the release
   - [ ] review-site on the landing page, review-ui on Try on
   - [ ] Shipper releases; Marketer makes the launch kit (Design Studio slides, captions, X thread, Reddit maker post)

## Next round (added 2026-12-01)

6. **Link import**
   - [x] Take the link out of shared text ("Look what I found… https://…"), import on paste, follow short links to the product page (`extractLink` in `src/lib/utils.ts`)
   - [ ] PWA `share_target` so Share → Drapr opens the new-piece dialog with the link
   - [ ] Fallback reader for shops that block us (Myntra, Ajio), so the photo and tags still arrive
7. **Draping**
   - Cause found: the free engine drapes one garment per call; once the top is on, the bottom only goes to region-masked spaces (often down), the outer layer and accessories go to the in-browser edit pass, and a top-only result still counts as success, so the chain never reaches an engine that renders the whole outfit in one go. `GEMINI_IMAGE_API_KEY` (Drapr Studio) is not set in production, and Lovable AI answers 403: every render since September came from the free engine. Free-engine renders can also pass Vercel's 300 s limit and stay `running`.
   - [ ] A partial free-engine render is not a success while a whole-outfit engine is left in the chain
   - [ ] Fund Drapr Studio (paid Gemini image key) as the main engine; free engine only as the last resort
   - [ ] Layering order and accessory placement in the prompt (inner top, outer layer open/closed, bottoms with break and hem, glasses on the face, jewellery by type)
8. **Backend move** (decision pending: Neon or Cloudflare)
   - [ ] Postgres, auth (own Google client named Drapr, callback on drapr's own domain), data and users moved; R2 stays for files
9. **Owner board**
   - [ ] Owner-only page: sign-ups, active closets, renders per day, success by engine, failures, imports by retailer. Counts only, no personal data. Today's `loadUsageStats` runs without the service key in production, so it sees only the owner's own rows.

## After launch (ideas, not scheduled)

Wear tracking and cost per wear, an outfit calendar, seasonal rotation reminders, a style quiz, multi-person try-on, affiliate shop links (`shopUrl` in `src/lib/colour-shades.ts`).
