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

| Family | Token | Used for |
| --- | --- | --- |
| **Bodoni Moda** | `--font-display` / `.display` | Headlines. High-contrast didone; only works large — never below ~28px. |
| **Familjen Grotesk** | `--font-sans` | Body copy, forms, everything default. |
| **Outfit** | `--font-ui` / `.micro` | Labels, nav, marquee, buttons. ~11.5px, medium, uppercase, 0.16em tracking. |

Fonts are loaded via `<link>` in `src/routes/__root.tsx` — **not** `@import` in CSS
(Tailwind v4's Lightning CSS resolves imports from disk and would fail).

Two helper classes carry most of the look:
- `.display` — Bodoni, tight tracking, tight leading.
- `.micro` — mono, uppercase, letter-spaced, small.

---

## 4. Layout

- Page container: `mx-auto w-full max-w-[1600px] px-5 sm:px-8`. Wide, magazine-like.
- Sections separated by `border-t border-border pt-10`, headed with a `.display text-5xl`.
- Grids: 2 cols mobile → 3 sm → 5 lg for dense card sets (wardrobe, results).
- Media wells are `aspect-[3/4]` (garment/portrait ratio) on `bg-secondary`.
- Sticky header: `bg-background/85 backdrop-blur` with a bottom hairline.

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
- `animate-fade-in`, `hover-scale` for entrances and card lift.
- Every animation respects `prefers-reduced-motion: reduce`.

---

## 6. Components

- **Buttons** are bordered rectangles with `.micro` labels. Primary =
  `border-foreground bg-foreground text-background`. Secondary = `border-border`, hover
  `hover:border-foreground`. Icon buttons are `border border-border p-1.5`.
- **Segmented pickers** (feedback kind, filters) are adjoining `-ml-px` bordered cells;
  the selected cell inverts to `bg-foreground text-background`.
- **Dialogs** are shadcn primitives with a `.display text-4xl` title.
- **Toasts** are sonner, mounted once in `__root.tsx`.
- **Empty states** are a single muted sentence — no illustrations, no cards.

---

## 7. Adding to the system

1. Need a new colour? Add an `oklch` token to `:root` **and** `.dark`, mirror it in
   `@theme inline`, then use the Tailwind class. Never inline it.
2. Need a new animation? Add the `@keyframes` at the bottom of `src/styles.css` next to
   the existing ones and gate it behind reduced-motion.
3. Need a new page? Match the pattern: `.display text-5xl` heading, hairline section
   rules, `.micro` metadata, wide container.
