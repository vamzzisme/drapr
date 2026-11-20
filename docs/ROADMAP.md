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

## After launch (ideas, not scheduled)

Wear tracking and cost per wear, an outfit calendar, seasonal rotation reminders, a style quiz, multi-person try-on, affiliate shop links (`shopUrl` in `src/lib/colour-shades.ts`).
