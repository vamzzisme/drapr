# Mistakes log

## Link-preview card drew a blank image panel
- When: `src/routes/api/og/look.$slug.tsx` - inlining the try-on render and garment photos into the satori/resvg card.
- Did: assumed stored images were PNG/JPEG and silently dropped anything else.
- Symptom: WhatsApp preview showed the title and "Styled by" but an empty grey left panel and blank piece thumbnails.
- Cause: `src/lib/image-compress.ts` saves every upload as **WebP** (`canvas.toDataURL("image/webp")`), and satori/resvg (`@cf-wasm/og`) cannot decode WebP - a WebP `<img>` renders as nothing, no error.
- Rule: anything that consumes stored images server-side must handle WebP. In the OG card, `inline()` re-encodes non-PNG/JPEG (and oversized) images to JPEG with `@cf-wasm/photon`. When the card output changes, bump `OG_VERSION` in `src/routes/look.$slug.tsx` - the card is CDN-cached for a day and chat apps cache by image URL.
