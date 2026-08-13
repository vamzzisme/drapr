# Drapr Browser Extension — drape any product page

Yes, this is buildable. A Manifest V3 extension works in Chrome, Edge, Brave, Arc and Opera from one build (Firefox needs a small manifest variant later).

## How it works for the user

1. User installs the extension and clicks "Connect to Drapr" once — a Drapr page issues a pairing token tied to their account.
2. On any product page (Myntra, Ajio, Flipkart, Zara, H&M, Nykaa, Amazon…), the extension detects the product image and shows a floating "Drape it" button.
3. Clicking it sends the product URL to Drapr, which reuses the existing importer (scrape image + auto-tag + price) and the existing try-on engine chain, draping it on the user's saved photo.
4. The result appears inside the extension popup with actions: Save to wardrobe, Open in Drapr, Download.

## What gets built

**1. Extension token auth**
- New table `extension_tokens` (id, user_id, token_hash, label, last_used_at, revoked_at) with RLS + GRANTs.
- A "Browser extension" section on the profile page: generate token, copy once, revoke.

**2. Public API for the extension** (`src/routes/api/public/extension/*`, bearer token in header, verified server-side)
- `POST /verify` — confirms the token, returns display name + whether a body photo exists.
- `POST /drape` — body `{ productUrl }`; runs the existing import + try-on pipeline against the user's default photo; returns the rendered image URL and job id.
- `POST /save` — saves the returned drape/garment into the wardrobe.
- CORS restricted to the extension origin; per-user rate limit reusing the guest-throttle pattern.

**3. The extension itself** (`extension/`)
- `manifest.json` (MV3), background service worker, content script, popup UI.
- Content script: product detection via og:image / JSON-LD / the same CDN heuristics already in the importer, so behaviour matches the in-app link import.
- Popup: connection state, product preview, Drape button, result view, links back to Drapr.
- Styled to match the Drapr editorial look (Boska display, Bodoni wordmark, same palette).

**4. Packaging + download page**
- Zip built into `public/drapr-extension.zip`, plus a `/extension` page with install steps and a fetch+blob download button.

## Technical notes

- Server routes live under `/api/public/*` so they bypass site auth; each handler verifies the bearer token itself and never trusts page-supplied data beyond the URL.
- The URL is re-validated through the existing SSRF guard (`safe-fetch.server.ts`) before fetching.
- Try-on reuses `src/lib/tryon/providers.server.ts` unchanged, so the free-engine chain, BYOK keys and engine labelling all carry over.
- Chrome Web Store publishing is optional and manual; until then it installs via "Load unpacked".

## Phasing

- Phase A: token auth + public API + profile UI.
- Phase B: extension (detection, popup, drape flow) + packaging + `/extension` page.

Stop for approval after Phase A.
