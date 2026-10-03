# Mistakes log

## Link-preview card drew a blank image panel
- When: `src/routes/api/og/look.$slug.tsx` - inlining the try-on render and garment photos into the satori/resvg card.
- Did: assumed stored images were PNG/JPEG and silently dropped anything else.
- Symptom: WhatsApp preview showed the title and "Styled by" but an empty grey left panel and blank piece thumbnails.
- Cause: `src/lib/image-compress.ts` saves every upload as **WebP** (`canvas.toDataURL("image/webp")`), and satori/resvg (`@cf-wasm/og`) cannot decode WebP - a WebP `<img>` renders as nothing, no error.
- Rule: anything that consumes stored images server-side must handle WebP. In the OG card, `inline()` re-encodes non-PNG/JPEG (and oversized) images to JPEG with `@cf-wasm/photon`. When the card output changes, bump `OG_VERSION` in `src/routes/look.$slug.tsx` - the card is CDN-cached for a day and chat apps cache by image URL.

## Shared-look images empty for anonymous visitors (the real cause of the blank preview)
- When: `loadSharedLook()` in `src/lib/share.server.ts` signing image URLs with `resolveImage()` for a visitor with no session (share page, WhatsApp crawler).
- Did: fixed only the WebP decoding and assumed signing worked, because images loaded fine while I was signed in.
- Symptom: preview card still had an empty left panel after the WebP fix; `inline()` got `null` sources.
- Cause: on deploys without R2 keys (and for legacy pre-R2 objects), `resolveImage` signs through Supabase Storage via `getAdmin()`. Without `SUPABASE_SERVICE_ROLE_KEY` (Vercel) that acts as the signed-in user - an anonymous request has no token, signing throws, and `resolveImage` swallows it and returns `null`. Storage policies only allowed `authenticated` reads.
- Rule: test public features signed out. Shared-look images go through `publicImage()`, which falls back to the anon storage client; migration `20261003120000_shared_look_images.sql` lets `anon` read exactly the objects of shared looks. Debug any preview with `/api/og/look/<slug>?debug=1`.
