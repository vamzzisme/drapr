# Drapr — Design System

Editorial fashion, not dashboard software. Think a printed lookbook that happens to be
interactive: paper stock, hairline rules, enormous display serif, monospace captions,
one acid accent.

---

## 1. Rules that are non-negotiable

1. **No hardcoded colours.** Never `text-white`, `bg-black`, `bg-[#fff]`. Use tokens:
   `bg-background`, `text-foreground`, `border-border`, `text-muted-foreground`,
   `text-accent`, `bg-secondary`, `text-destructive`.
2. **Radius is zero.** Every `--radius-*` token is `0px`. Nothing in Drapr is rounded.
3. **Hairlines, not shadows.** Structure comes from 1px `border-border` rules. Avoid
   drop shadows entirely.
4. **Negative-margin grids.** Cards use `-ml-px -mt-px border` so adjacent cells share a
   single hairline, like a contact sheet.
5. **Type does the shouting.** Hierarchy comes from scale contrast (5xl serif next to
   10px mono), never from colour.

---

## 2. Colour — "Paper & Ink"

All values are `oklch` and live in `src/styles.css`.

| Token | Light | Role |
| --- | --- | --- |
| `--background` / `--paper` | `oklch(0.966 0.008 91)` | warm bone paper |
| `--foreground` / `--ink` | `oklch(0.16 0.004 60)` | soft black ink |
| `--secondary` / `--muted` | `oklch(0.916 0.011 88)` | image wells, chips |
| `--muted-foreground` | `oklch(0.47 0.008 70)` | captions |
| `--border` / `--rule` | `oklch(0.855 0.011 84)` | hairline rules |
| `--accent` | `oklch(0.83 0.2 118)` | acid chartreuse — one per screen |
| `--destructive` | `oklch(0.53 0.2 27)` | failures only |

Dark mode inverts paper and ink (`.dark` block) and keeps the same accent.

**Accent discipline:** the accent is a highlighter, not a brand colour. The logo dot, an
active pulse, a saved bookmark — one or two marks per viewport. Never an accent-filled
button.

---

## 3. Typography

### 3.1 Families

| Family | Token | Used for |
| --- | --- | --- |
| **Bodoni Moda** | `--font-display` / `.display` | Headlines. High-contrast didone; only works large — never below ~28px. |
| **Familjen Grotesk** | `--font-sans` | Body copy, forms, everything default. |
| **Outfit** | `--font-ui` / `.micro` | Labels, nav, marquee, buttons. ~11.5px, medium, uppercase, 0.16em tracking. |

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
| `text-display-lg` | `clamp(2.75rem, 9vw, 7rem)` | 0.86 | Page `h1` (Wardrobe, Fitting Room, Looks, Settings, Account) |
| `text-display-md` | `clamp(2.25rem, 6vw, 4.5rem)` | 0.90 | Stat numerals, 404 |
| `text-display-sm` | `clamp(1.75rem, 4.5vw, 3rem)` | 0.95 | Section headings, dialog titles, outfit names |
| `text-display-xs` | `clamp(1.375rem, 3.4vw, 2rem)` | 1.0 | Logo, mobile nav items, engine names |
| `copy-lg` | `clamp(1rem, 1.4vw, 1.125rem)` | 1.65 | Lead paragraph |
| `copy` | `0.9375rem` | 1.6 | Default paragraph |
| `copy-sm` | `0.8125rem` | 1.55 | Card captions, helper text |
| `micro` | `0.72rem` | 1.1 | Uppercase Outfit labels, nav, buttons, marquee |
| `text-micro-sm` | `0.625rem` | 1.1 | Densest chips |

Helper utilities (all in `src/styles.css`):
- `.display` — sets the Bodoni family only; **pair it with a `text-display-*` class**,
  which supplies size, leading and tracking. It adds `padding-bottom: 0.06em` so tight
  leading doesn't clip descenders.
- `.micro` — Outfit, uppercase, `--text-micro`, 0.16em tracking.
- `.copy` / `.copy-lg` / `.copy-sm` — body copy in Familjen Grotesk.
- `.ui-label` — Outfit, sentence case, for non-uppercase UI text.

---

## 4. Layout & responsiveness

- Page container: `mx-auto w-full max-w-[1600px] px-4 sm:px-8`. Wide, magazine-like.
- Vertical rhythm: `py-10 sm:py-12` on pages, `border-t border-border pt-10` between
  sections, headed with `.display text-display-sm`.
- Grids: 2 cols mobile → 3 `sm` → 4 `md` → 5 `lg` for dense card sets (wardrobe, results).
  An extra `xs` breakpoint (`26rem`) exists for very narrow phones.
- Media wells are `aspect-[3/4]` (garment/portrait ratio) on `bg-secondary`.
- Sticky header: `bg-background/90 backdrop-blur` with a bottom hairline.

### Mobile rules

1. **Nav collapses below `md`.** The desktop link row is `hidden md:flex`; phones get a
   `Menu` button that opens a full-width panel of Bodoni links plus the account/sign-in
   action. It closes on route change and on `Escape`, and locks body scroll while open.
   Signed-in users see their portrait/initial, display name and email, with profile and
   log-out actions. Desktop uses an aligned dropdown; mobile keeps the same information
   inline in the expanded panel so no account action is hidden behind a second overlay.
2. **Header rows use `grid-cols-[minmax(0,1fr)_auto]`** on mobile and promote to `flex` at
   `md`, so a long email or garment name truncates instead of pushing the layout sideways.
3. **Primary buttons are `w-full` on mobile, `sm:w-auto`.** Never a stranded 40%-wide button.
4. **Hover-only affordances are always visible on touch.** Card action rows use
   `opacity-100 md:opacity-0 md:group-hover:opacity-100`.
5. **Filter chips scroll horizontally** (`-mx-4 overflow-x-auto px-4`) instead of wrapping
   into four ragged rows.
6. **Dialogs are `w-[calc(100vw-1.5rem)] p-5`** on phones, `sm:max-w-*` and `p-6` above.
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

### Generation animation (`GeneratingCanvas`)
Shown while a try-on job is `queued` or `running`, and under the run button:
- `grain-drift` — an 8-column dot field slowly drifting and scaling (9s).
- `dot-pulse` — per-dot opacity/scale pulse with staggered delays, so the field shimmers.
- `grain-flicker` — an SVG `feTurbulence` noise layer flickering in 3 steps (1.1s),
  `mix-blend-multiply`, giving the analog film grain.
- `sheen-sweep` — an accent-tinted band sweeping vertically (2.6s).

### Other
- `marquee-track` — the footer ticker.
- `hero-grain` — static `feTurbulence` wash multiplied over hero photography.
- `RestyleCanvas` — canvas particle "sand dissolve": each pixel of the source image is
  scattered on a noise vector and settles back as the render completes. Falls back to a
  static frame under `prefers-reduced-motion`.
- `animate-fade-in`, `hover-scale` for entrances and card lift.
- Every animation respects `prefers-reduced-motion: reduce`.

---

## 6. Components

- **Buttons** are bordered rectangles with `.micro` labels. Primary =
  `border-foreground bg-foreground text-background`. Secondary = `border-border`, hover
  `hover:border-foreground`. Icon buttons are `border border-border p-1.5`.
- **User menu** is a zero-radius, shadowless dropdown aligned to the header trigger. Its
  identity block uses `.micro` for the name and `.copy-sm` for the email; destructive
  log-out remains visibly separate below a hairline.
- **Segmented pickers** (feedback kind, filters) are adjoining `-ml-px` bordered cells;
  the selected cell inverts to `bg-foreground text-background`.
- **Dialogs** are shadcn primitives with a `.display text-4xl` title.
- **Toasts** are sonner, mounted once in `__root.tsx`, anchored **top-center** with a
  charcoal (`bg-foreground`) body, square corners, no shadow and an accent-coloured icon.
- **Icon actions** use `IconAction`, which pairs the icon with a required tooltip label so
  no icon-only control ships unexplained.
- **Skeletons** stand in for every async region — square corners, never spinners.
- **Images** always render through `SmartImage` (`src/components/atelier/smart-image.tsx`): the parent owns the aspect ratio, a shimmering paper block holds the box while the file decodes, the picture cross-fades in, and missing or broken sources degrade to a quiet caption. No layout shift, ever.
- **Empty states** are a single muted sentence — no illustrations, no cards.

---

## 7. Adding to the system

1. Need a new colour? Add an `oklch` token to `:root` **and** `.dark`, mirror it in
   `@theme inline`, then use the Tailwind class. Never inline it.
2. Need a new animation? Add the `@keyframes` at the bottom of `src/styles.css` next to
   the existing ones and gate it behind reduced-motion.
3. Need a new page? Match the pattern: `.display text-5xl` heading, hairline section
   rules, `.micro` metadata, wide container.


## Interaction rules

- Text selection is disabled app-wide for an app-like feel; inputs, textareas
  and anything marked `.selectable` stay selectable.
- Image parallax is currently removed; `ParallaxMedia` is a static wrapper kept
  in place so the motion can be rebuilt later.
