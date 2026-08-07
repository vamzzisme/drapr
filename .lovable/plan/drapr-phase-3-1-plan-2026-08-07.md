# Drapr — Phase 3.1 Plan

## Goal

A polish pass focused on the fitting-room experience, visual consistency, and small but high-impact UX fixes. The big infrastructure work (R2, outfit-level try-on, AI stylist) is deferred to Phase 4.

## 1. Sand-dissolve rendering animation

Replace the current grainy dot-field with a reusable **Instagram AI Restyle**-style particle animation that dissolves the source image while a try-on is rendering.

- Create a new `src/components/atelier/restyle-canvas.tsx` component:
  - 9:16 vertical card container with a drop/upload zone.
  - Reads source image pixels via an offscreen `<canvas>`.
  - Splits pixels into 1.5–2 px particle objects that keep their original RGB.
  - Animates particles with a slow upward float + horizontal drift, fading alpha to 0 over a 3-second cycle that loops while processing.
  - Keeps a heavily blurred, low-opacity copy of the original image as an ambient background layer.
  - Ends with a clean fade-out when the result is ready.
- Adapt the aesthetic for Drapr:
  - Use the Drapr dark palette (`#121212` charcoal background in dark mode, or the existing paper/ink palette for light mode) instead of the generic neon theme.
  - Wire it into `src/routes/_authenticated/try-on.tsx` so it appears during the rendering state (single-garment and, later, outfit-level try-on).
  - Replace the existing `GeneratingCanvas` usage in the fitting room, but keep `GeneratingCanvas` as a fallback for non-image loading states.
- Add a simulated "Complete" transition for the dev/test state that fades the particle field and reveals a placeholder restyled image (or the real result) with a subtle neon accent filter.

## 2. Merge save/bookmark actions

- In the fitting-room results, remove the separate bookmark and "Save as look" icon buttons.
- Replace with a single primary action: **Save**.
  - If the result is a try-on job, "Save" toggles `is_saved` (saved to fits).
  - If the result is a single garment, offer a dropdown or secondary action to "Save as look" (creates a one-piece outfit).
- Update the results grid to show a single, consistent saved state indicator.

## 3. Tooltips on hover

- Add hover tooltips to all icon-only buttons in:
  - Wardrobe cards (favourite, edit, delete).
  - Body-photo actions (make primary, delete).
  - Fitting-room result actions (save, save as look, download, delete).
  - Navigation icon buttons (mobile drawer, account menu).
- Use the existing shadcn tooltip primitive if available, or a lightweight custom tooltip component.

## 4. Design consistency pass

### Green dot / accent marker
- Audit the hero page, footer, and any headings that use a decorative dot.
- Make the dot consistently use the Drapr accent color (the existing `--accent` token) so it reads as a brand signature.

### Toast / notification position
- Move toast/breadcrumb notifications from the default bottom-center position to **top-center** of the viewport.
- Restyle the toast container to match the editorial fashion direction: sharp corners, dark charcoal (or paper, depending on the theme) background, thin monospaced labels, and minimal motion.
- Ensure the toast does not overlap the navbar or hero headline on the home page.

### Greyed-out buttons
  - Likely causes: disabled states on form fields that stay disabled after errors, stale loading states, or incorrect `disabled` logic in mutations.
  - Fix the root cause and add a consistent disabled style that is visually intentional, not accidental.

### Reduce AI wording
- Audit all user-facing copy for AI-heavy phrasing ("AI-generated", "rendered by AI", etc.).
- Rewrite labels to be simpler and more fashion-focused: "Render the fit", "Styled result", "Generated preview", etc.

## 5. Settings simplification

- The current engine/model picker uses large cards and takes up too much space. Replace it with a simple, conventional control: a single labelled select listing the available engines.
- Keep the BYO key inputs (OpenAI, Gemini) below the selector as plain, compact fields.
- Add a **Background removal** toggle so the user can turn automatic garment cutouts on or off.
- Tighten overall settings spacing so the page reads as a normal settings form rather than a marketing grid.

## 6. Hero page redesign

- Rethink the current "Arrivals" section or hero layout.
- Add aesthetic, grainy, editorial fashion imagery beside the main headline — moody film-grain model shots in the Drapr paper/ink palette rather than glossy stock photography.
- Generate these images so they are licence-safe and stylistically consistent (rather than pulling directly from Pinterest, which has licensing issues); match the grainy, high-contrast, editorial reference look.
- Keep the existing typography and headline, but strengthen the visual hierarchy with imagery and less text.
- Ensure the new hero is responsive and still fast-loading (lazy-load images, optimised assets).

## 7. Looks page: bento-style outfit blocks

- When a user saves an outfit, render it on the Looks page as a **bento-style composition** of garment images arranged around the model/body shot.
- Each outfit card shows:
  - The primary body shot or a placeholder silhouette as the central anchor.
  - The outfit's garments as small blocks draped around the model.
- Support multiple outfit blocks on the page (grid of bento compositions).
- Keep the existing list/detail views if needed, but make the bento block the default view.

## 8. Skeleton loaders everywhere

- Replace static loading text/spinners with skeleton placeholders on:
  - Wardrobe grid and filters.
  - Looks list.
  - Fitting-room results and body-photo list.
  - Feedback inbox.
  - Account and settings forms.
- Use the same skeleton style (pulsing `--secondary` blocks) everywhere for consistency.

## 9. Background removal for garments (client-side)

- Add automatic background removal for uploaded garment photos so they sit cleanly on the bento blocks and canvas renders.
- Runs **entirely in the browser** via `@huggingface/transformers` (segmentation model), so there is no per-image token cost and no image leaves the device for this step.
- The model is lazy-loaded only when the user uploads a garment with the feature enabled, so it never affects initial page load.
- Controlled by the Settings toggle from section 5; defaults to on, with a clear note that the first cutout downloads the model once.
- Shows progress during processing and falls back to the original image if segmentation fails.

## 10. Documentation & QA

- Update `ROADMAP.md` and `DESIGN.md` with the new hero direction and bento layout.
- Verify every page at 390px width again after the hero and Looks changes.
- Run lint, typecheck, and build before finishing.

## Out of scope (Phase 4)

- Cloudflare R2 migration.
- Outfit-level try-on (rendering an entire look at once).
- AI stylist suggestions.

## Acceptance criteria

- The fitting room shows the sand-dissolve particle animation while a try-on is rendering.
- Results have one clear save action instead of two.
- Every icon-only button has a tooltip.
- The dot accent is consistent across hero, footer, and headings.
- No buttons remain randomly disabled.
- Settings uses a simple engine selector plus a background-removal toggle.
- Hero page uses grainy editorial fashion imagery next to the headline.
- Uploaded garments get client-side background removal when the toggle is on.
- Toasts appear top-center in the Drapr style.
- Looks page shows bento-style garment blocks around the model.
- Skeleton loaders appear on every async list/form.
- Lint, typecheck, and build pass.

## Notes

- Hero imagery will be generated in a grainy editorial style to stay licence-safe; if you'd rather supply your own model shots, upload them and I'll swap them in.
