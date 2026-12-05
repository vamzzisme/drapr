# Drapr — Design System

A phone app first (it ships to the Play Store), with a fashion-magazine voice: warm paper,
soft rounded cards with a gentle lift, photos doing the talking, a serif wordmark, one
honey-gold accent used as a highlighter. Lively and youthful, never boxy.

---

## 1. Rules that are non-negotiable

1. **No hardcoded colours.** Never `text-white`, `bg-black`, `bg-[#fff]`. Use tokens:
   `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-sand`,
   `text-accent`, `bg-secondary`, `text-destructive`.
2. **Rounded, not square.** Controls are pills (`rounded-full`), photo cards are
   `rounded-3xl` outside / `rounded-[1.15rem]` on the photo, sheets and dialogs `1.75rem`.
   Any `<button>`/`<a>`/`<label>` with `.micro` is a pill automatically (components layer
   in `styles.css`); a `rounded-*` class on it still wins.
3. **Surfaces, not hairlines.** Structure comes from `bg-card` surfaces on the paper with
   a soft lift (`softCard` in `page-top.tsx`), `ring-1 ring-border/70` for quiet outlines.
   No contact-sheet hairline grids, no `-ml-px` cells.
4. **No big page names.** App screens open with `PageTop`: a modest `text-display-xs`
   title, a muted one-line note, and the page's main action on the right. The tab bar
   already says where you are. No taglines, eyebrows, or stock hero photos.
5. **Photos lead.** The user's own photos (pieces, body shots, renders) are the imagery.
   Category tiles show a piece from that category; Home's feature card shows the latest fit.

---

## 2. Colour — "Paper & Ink"

All values are `oklch` and live in `src/styles.css`.

| Token | Light | Role |
| --- | --- | --- |
| `--background` / `--paper` | `oklch(0.955 0.017 78)` | warm cream paper |
| `--foreground` / `--ink` | `oklch(0.16 0.004 60)` | soft black ink |
| `--secondary` / `--muted` | `oklch(0.895 0.03 72)` | image wells, chips |
| `--muted-foreground` | `oklch(0.46 0.022 60)` | captions |
| `--border` / `--rule` | `oklch(0.84 0.026 70)` | quiet outlines (`ring-border/70`), dashed drop zones |
| `--card` | `oklch(0.935 0.024 74)` | raised surfaces: warm tan cards, chips |
| `--sand` | `oklch(0.87 0.042 70)` | warm tan: secondary fills (Save, hover on round buttons) |
| `--accent` | `oklch(0.72 0.12 70)` | honey gold, one per screen (dark mode `oklch(0.78 0.12 74)`) |
| `--destructive` | `oklch(0.53 0.2 27)` | failures only |

Dark mode inverts paper and ink (`.dark` block) with a slightly lighter gold.

**Accent discipline:** the accent is a highlighter, not a brand colour. The logo dot, an
active pulse, the toast icon — one or two marks per viewport. Never an
accent-filled button. Primary actions are ink pills (`primaryPill`). A favourite is a
solid red heart (`fill-red-500 stroke-red-500`), never the accent.

---

## 3. Typography

### 3.1 Families

| Family | Token | Used for |
| --- | --- | --- |
| **Boska** | `--font-display` / `.display` | Headlines. High-contrast didone; only works large — never below ~28px. |
| **Satoshi** | `--font-sans` | Body copy, forms, everything default. Self-hosted variable file (300 to 900). |
| **Satoshi** | `--font-ui` / `.micro` | Labels, nav, marquee, buttons. ~11.5px, medium, uppercase, 0.16em tracking. |

Fonts are loaded via `<link>` in `src/routes/__root.tsx` — **not** `@import` in CSS
(Tailwind v4's Lightning CSS resolves imports from disk and would fail).

### 3.2 The type scale (single source of truth)

Every size in the app comes from a `--text-*` token declared in `@theme inline` in
`src/styles.css`. Each token also carries its own line-height, tracking and weight, so a
single class sets the whole style. **Never write `text-[clamp(...)]`, `text-5xl`, or a raw
`leading-*` in a component** — if a size is missing, add a token.

| Class | Token value | Line-height | Used for |
| --- | --- | --- | --- |
| `text-display-xl` | `clamp(3.25rem, 12vw, 13rem)` | 0.84 | Home + auth hero only |
| `text-display-lg` | `clamp(2.75rem, 9vw, 7rem)` | 0.86 | Public pages only (landing, auth) |
| `text-display-md` | `clamp(2.25rem, 6vw, 4.5rem)` | 0.90 | Stat numerals, 404 |
| `text-display-sm` | `clamp(1.75rem, 4.5vw, 3rem)` | 0.95 | Section headings, dialog titles, outfit names |
| `text-display-xs` | `clamp(1.375rem, 3.4vw, 2rem)` | 1.0 | App page titles (`PageTop`), logo, sheet titles |
| `copy-lg` | `clamp(1rem, 1.4vw, 1.125rem)` | 1.65 | Lead paragraph |
| `copy` | `0.9375rem` | 1.6 | Default paragraph |
| `copy-sm` | `0.8125rem` | 1.55 | Card captions, helper text |
| `micro` | `0.72rem` | 1.1 | Uppercase Outfit labels, nav, buttons, marquee |
| `text-micro-sm` | `0.625rem` | 1.1 | Densest chips |

Helper utilities (all in `src/styles.css`):
- `.display` — sets the Boska family only; **pair it with a `text-display-*` class**,
  which supplies size, leading and tracking. It adds `padding-bottom: 0.06em` so tight
  leading doesn't clip descenders.
- `.micro` — Outfit, uppercase, `--text-micro`, 0.16em tracking.
- `.copy` / `.copy-lg` / `.copy-sm` — body copy in Satoshi.
- `.ui-label` — Outfit, sentence case, for non-uppercase UI text.

---

## 4. Layout & responsiveness

- Page container: `mx-auto w-full max-w-[1600px] px-4 sm:px-8`. Wide, magazine-like.
- Vertical rhythm: `py-10 sm:py-12` on pages, `border-t border-border pt-10` between
  sections, headed with `.display text-display-sm`.
- Grids: 2 cols mobile → 3 `sm` → 4 `md` → 5 `lg` for dense card sets (wardrobe, results).
  An extra `xs` breakpoint (`26rem`) exists for very narrow phones.
- Media wells are `aspect-[3/4]` (garment/portrait ratio) on `bg-secondary`.
- Sticky app bar: `bg-background/85 backdrop-blur`, no bottom rule.

### Mobile rules (phones first)

1. **App bar:** the DRAPR. wordmark and one round 44px menu button; no bottom rule.
   Desktop keeps the text nav row. No footer inside the app; the marketing footer is
   for the public landing page only.
2. **Tab bar:** a floating frosted pill (`bg-card/90`, big soft shadow). Inactive tabs
   are icons; the active tab sits in a dark ink pill that glides between tabs and shows
   its label.
3. **Filters are tiles or pills that scroll sideways** (`-mx-4 overflow-x-auto px-4`),
   never wrapped rows. Wardrobe uses icon tiles (`CategoryIcon` in `category-icon.tsx`, one
   icon per category); Try on uses layer pills.
4. **Dialogs are bottom sheets on phones** (rounded top, grab handle, safe-area padding)
   and centred cards from `sm`. Confirms (`AlertDialog`) stay centred.
5. **Floating actions:** the page's main action floats as a dark pill just above the tab
   bar when it matters (Try on's Drape). Actions on a photo float down its right edge as
   round frosted buttons.
6. Hover-only affordances are always visible on touch.
7. Nothing may exceed the viewport width — `document.scrollWidth` must equal the device
   width at 390px on every route.

---

## 5. Motion

Motion is editorial: it slides and rolls, it never bounces.

### Nav text-roll (hover)
Each nav link renders its label twice inside an `overflow-hidden`, `1.1em`-tall box. On
hover/focus both lines translate up by `1.1em`, so the real label exits the top while its
ghost rolls in from below.

```
.roll            → height: 1.1em; overflow hidden
.roll-line       → transition: transform 260ms cubic-bezier(.65,0,.35,1)
.roll-line-ghost → absolutely stacked one line below
:hover           → translateY(-1.1em)
```

### Drape animation (`RestyleCanvas`, `.drape-*` in styles.css)
Shown on the stage while a try-on is queued or running. Pure CSS, so it is cheap on
slow phones:
- `drape-photo` — the body shot in soft focus (2.5px blur, desaturated) that slowly breathes.
- `drape-sweep` — a band of light (white with an accent tint) sweeping down the photo,
  with a thin glowing scan line through it.
- `drape-mote` — 22 small glowing motes drifting up and swaying (fixed spread, so server
  and client match).
- `drape-glint` — four small sparkles twinkling at staggered delays.
- Progress on a dark scrim at the bottom: small white text (accent dot, label,
  `42% · 0:14`) over a thin white-to-accent bar.
- `drape-reveal` — a finished render unblurs as it wipes in from the top.

### Other
- `marquee-track` — the footer ticker.
- `hero-grain` — static `feTurbulence` wash multiplied over hero photography.
- `animate-fade-in`, `hover-scale` for entrances and card lift.
- Every animation respects `prefers-reduced-motion: reduce`.

---

## 6. Components

- **PageTop / primaryPill / softCard** (`src/components/atelier/page-top.tsx`): the shared
  page top row, the dark pill for a page's main action, and the card surface class.
- **Buttons** are pills. Primary = ink pill (`bg-foreground text-background`, soft shadow).
  Secondary = `bg-secondary` or `bg-card ring-1 ring-border`. Icon buttons are round.
- **Cards** (pieces, results, drapes): `softCard` (28px radius, 8px padding) with the
  photo in `cardMedia` (20px). Radii nest: inner = outer minus padding, and the round
  buttons in the bottom corners (36 to 40px) sit on the card's curve. Text lines up
  8px in from the photo edge. Heart and Save sit on the photo in frosted circles.
- **Try on picker** (`LayerPicker` in `garment-rails.tsx`): layer pills (Top, Bottom,
  Dress, Outer, Extras). A dress drapes top to bottom, so it blocks Top and Bottom and
  they block it: the blocked layer dims and says why in a sand note that show the picked piece's thumb, over one sideways row of tiles;
  a picked tile gets an ink ring and a check badge.
- **Stage** (`try-on-parts.tsx`): one big rounded photo. The body-shot switcher sits
  bottom-left, away from the face: collapsed to the current shot, it fans the others out
  upward on tap. Hints are small white text on a dark scrim at the bottom, no box.
  No photo yet = an upload card with a camera button and short tips.
- **Phone menu** (`site-chrome.tsx`): a floating rounded panel from the right with a
  profile card, rows with round icon wells in one card, and Log out on its own.
- **Toasts** are sonner, top-centre: a dark frosted rounded card with the icon in a soft
  circle and an accent pill for the action.
- **Form fields** (`Field` in `garment-dialog.tsx`, `.field` in styles.css): a filled
  rounded box with a small muted label inside and the value at 16px medium under it,
  so the value leads. Focus outlines the box in ink. Selects get a chevron.
- **Menus and popovers** are `rounded-2xl` with `rounded-xl` items; focus = `bg-secondary`.
- **Chat** (Stylist): bubbles are `rounded-3xl` with the tail corner tightened; the
  composer floats as a frosted rounded bar above the tab bar.
- **Skeletons** match the shape they stand in for (rounded cards, pill lines).
- **Images** always render through `SmartImage`: the parent owns the aspect ratio, a
  shimmering block holds the box, the picture cross-fades in, broken sources degrade to a
  quiet caption.
- **Empty states** are one muted sentence on a `bg-card` rounded block.

---

## 7. Adding to the system

1. Need a new colour? Add an `oklch` token to `:root` **and** `.dark`, mirror it in
   `@theme inline`, then use the Tailwind class. Never inline it.
2. Need a new animation? Add the `@keyframes` at the bottom of `src/styles.css` next to
   the existing ones and gate it behind reduced-motion.
3. Need a new page? Start with `PageTop`, put content on `bg-card` rounded surfaces,
   use pills for actions, and check it at 390px first.


## Interaction rules

- Text selection is disabled app-wide for an app-like feel; inputs, textareas
  and anything marked `.selectable` stay selectable.
- Image parallax is currently removed; `ParallaxMedia` is a static wrapper kept
  in place so the motion can be rebuilt later.
