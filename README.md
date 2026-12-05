# Drapr

[![Website](https://img.shields.io/badge/website-drapr.vercel.app-blue)](https://drapr.vercel.app) ![platform](https://img.shields.io/badge/platform-web-lightgrey) ![TypeScript](https://img.shields.io/badge/built%20with-TypeScript-3178C6)

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/thevxmzstudio)

**Your wardrobe, digitised. Your fits, rendered.**

Drapr is an AI virtual try-on and digital wardrobe. Photograph your clothes, let AI tag
them for you, upload a photo of yourself, and see any garment draped onto your body —
photorealistically, not pasted on top.

---

## What you can do

| Area | What it does |
| --- | --- |
| **Studio** (`/`) | Landing view: what Drapr is, quick entry into the wardrobe and fitting room. |
| **Wardrobe** (`/wardrobe`) | Add garments with a photo, name, brand, colour, category, season, occasion and notes. Favourite, edit and delete. **Auto-tag with AI** fills the whole form from the photo. |
| **Fitting Room** (`/try-on`) | Upload body photos, pick a garment, render a try-on. Results can be **saved**, **turned into a look**, **downloaded** and **deleted**. |
| **Looks** (`/looks`) | Outfits — named combinations of garments from your wardrobe. |
| **Account** (`/account`) | Display name, portrait (avatar-sized) and measurements, plus a **Settings** section: try-on engine, background-removal toggle and your Gemini / OpenAI keys. |
| **Pricing** (`/pricing`) | Free tier today, Pro placeholder. Footer-only link. |
| **Privacy** (`/privacy`) | What is stored, where it lives and how to have it deleted. Footer-only link. |
| **Feedback** | A feedback button in the footer for bugs, feature ideas and design notes. |

## Install it on your phone

Drapr is a progressive web app. On iPhone open it in Safari, tap Share, then
"Add to Home Screen". On Android open it in Chrome, tap the menu, then
"Install app". It launches full screen with its own icon — no store required.

## One free render, no account

The landing page carries an instant try-on: drop in a body shot and a garment
photo and the render engine drapes it. One render per browser, then sign in to
keep going. The landing page also carries install directions and an FAQ.

## Sign-in is optional

Without an account your closet lives in a secure cookie on this device and everything
works. When you sign in (email + password, or Google), the closet you already built is
**claimed** by your account — nothing is lost — and it follows you to every device.

## Privacy

- Body photos and garment images live in a **private** storage bucket; images are served
  through short-lived signed URLs.
- Every row is scoped to a closet, and closets are scoped to you.
- Feedback is server-only: it can never be read from the browser.
- If you use the "bring your own key" try-on engine, that key is stored against your
  closet and used server-side only.

## Try-on engines

1. **Drapr Studio (default)**: Gemini image model on Drapr's key; actually drapes the garment.
2. **Lovable AI**: shared Lovable credits, next in line.
3. **Free engine (Hugging Face Spaces)**: no API key. Tries WeShopAI, IDM-VTON, CatVTON and
   OOTDiffusion, each only for the garments it can drape, so one sleeping Space does not fail
   the drape. Slower (typically 20s to 3min, shared queue). Optional env: `HF_TOKEN`, `HF_SPACE_ID`.
   Outer layers and accessories are added afterwards by an in-browser edit pass.
4. **Gemini or OpenAI (your key)**: keys pasted in Settings; when set, they go first.

If the selected engine fails, Drapr falls down the chain automatically.

## Running it

```bash
bun install
bun run dev     # http://localhost:8080
```

The backend (database, auth, storage, AI gateway) is provisioned by Lovable Cloud — no
local database setup is needed.

## Deploying to Vercel with Google sign-in

If you host on Vercel, Google sign-in requires your own Google OAuth client. Google's
authorized redirect URI is the backend callback ending in `/auth/v1/callback`; the Vercel
`https://<your-domain>/auth` URL belongs in the backend redirect allow-list. See the full
step-by-step in [`TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md#google-sign-in-fails-on-vercel-404-off-the-rail), including the [exact environment variables to set in Vercel](./docs/TROUBLESHOOTING.md#environment-variables-to-set-in-vercel) and where each value is pasted.

Email/password sign-up is currently **auto-confirmed** — new accounts are signed in immediately, no confirmation email. Re-enable confirmation later from Cloud → Users → Auth Settings.

## Developer docs

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — full feature-by-feature technical reference.
- [`docs/DESIGN.md`](./docs/DESIGN.md) — the design system: tokens, type, motion, layout rules.
- [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) — symptom → cause → fix for known failure modes.
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — what is shipped and what is next.
- `docs/notes/`: the latest audit and the older suite guidelines.
- [`MISTAKES.md`](./MISTAKES.md): lessons for agents. `marketing/`: `brand/`, `screenshots/`, `social/` (post generator: `marketing/social/render.sh`).

## Browser extension (MV3)

Source lives in `extension/`, packaged to `public/drapr-extension.zip`.

- `content.js` — detects fashion products via JSON-LD, microdata, OpenGraph/retailer meta tags and DOM heuristics (portrait-biased image scoring, srcset widest pick), and derives a product id from SKU or URL patterns.
- `popup.js` — stores the Drapr address + extension token in `chrome.storage.local`, verifies it against `/api/public/extension/verify`, then calls `/drape` and `/save`.
- `background.js` — service worker that relays scan requests and injects the content script when a tab predates the install.

Install: unzip, open `chrome://extensions`, enable Developer mode, Load unpacked.
Repackage after edits: `cd extension && zip -r ../public/drapr-extension.zip .`

## Public pages vs signed-in studio

- `/` — public landing: hero, how it works, one free guest render, the browser-extension install section (`#extension`), PWA install steps and FAQ.
- `/extension` — full MV3 install guide for Chrome/Edge plus token and permission troubleshooting; download button pulls `public/drapr-extension.zip` via fetch+blob.
- `/studio` — signed-in only (under `_authenticated`): stats, recent drapes, untried pieces and suggested pairs.
