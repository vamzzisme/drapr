# Drapr — profile, pages and fitting-room polish

## 1. Profile page becomes the single account surface
- Shrink the portrait to a small circular avatar (DP-sized, ~96px) with a discreet "Change" affordance instead of the tall 3:4 upload panel.
- Soften the page: lighter section rhythm, calmer headings, grouped blocks for Identity, Measurements and Settings.
- Move everything from Settings into the profile page as a **Settings** section with sub-sections:
  - Try-on engine (chooser kept, defaults reordered so Gemini-with-your-key leads)
  - Garment cutouts (background removal, off by default)
  - Gemini key / OpenAI key, each with a small eyebrow such as "Saved 9 Aug 2026, 14:02"
- Delete `/settings` entirely and drop it from nav and footer.

## 2. New public pages
- **Privacy policy** at `/privacy` — what is stored, where images live, that AI keys stay server-side, guest try-on limits, deletion requests. Linked only from the footer Index list, never the navbar.
- **Pricing** at `/pricing` — static placeholder: Free tier (current features) and a Pro tier marked "Coming soon" with disabled buttons. No payment wiring. Footer link only.

## 3. Fitting room
- Rename the "Results" heading to **Outfits**.
- Remove the BYOK / engine notice under the results area.
- Grid limits: mobile shows at most 4 drapes (2 rows of 2) inside a swipeable carousel paging 4 at a time; desktop shows a single row, also paged.
- Keep the existing lightbox behaviour for opening a drape.

## 4. Behaviour and polish
- Lock page scrolling while the boot curtain / route loader is on screen, restoring it after.
- Background removal defaults to off (both the stored preference read and the toggle).
- Footer: add a developer sign-off line — "Built by @vxmz".

## 5. SEO and small fixes
- Unique title, description, og:title, og:description, og:type and twitter:card on `/privacy` and `/pricing`; canonical and og:url self-referencing.
- Re-check the routes touched here for a single H1, alt text on images and correct heading order.
- Fix fallout from removing `/settings`: nav lists, footer index, any in-app links pointing there.

## Technical notes
- `src/lib/preferences.ts`: flip the background-removal default from on to off.
- `src/routes/_authenticated/account.tsx` absorbs the contents of `src/routes/_authenticated/settings.tsx`; that file is deleted and the route tree regenerates.
- Key timestamps come from the existing `updated_at` on the AI-keys row; it is shared by both keys, so the eyebrow reads as "keys updated" rather than per-key. Per-key timestamps would need two extra columns — say the word and I will add them.
- Carousel uses the existing embla-based `components/ui/carousel`.
- Scroll lock applied via a body class toggled by the route loader / boot curtain.