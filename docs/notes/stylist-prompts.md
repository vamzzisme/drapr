# Stylist prompts: what goes where

## The knowledge store (edit here)

`src/lib/style-rules.ts`
- `STYLE_KNOWLEDGE`: the fashion rules in plain words. Every styling prompt reads it through `STYLIST_CRAFT`.
- `ruleBreaks()`: the same hard rules as code. Change both together. `tests/unit/style-rules.test.ts` guards them.
- `pieceLine()`: how one wardrobe piece is written into a prompt (name, colour, brand, category, "indian wear", cut for, season, occasion, favourite).
- `wardrobeGaps()`: counts per category, so buys fill gaps.

`src/lib/stylist-craft.ts`
- `STYLIST_CRAFT`: how the stylist thinks (colour, face, build, taste) plus `STYLE_KNOWLEDGE`.
- `SCORING`: the 1-10 rubric.

## Shared client context

`src/lib/rate-outfit.server.ts`
- `clientBrief()`: who they dress as, measurements, usual size, and the colouring read (undertone, depth, contrast, season, face shape, build, frame, shades that flatter or to avoid). The colouring read is only included when they opted in.
- `tasteBrief()`: favourite pieces, saved try-ons, and Looks rated high (7+) or low (4 or under).

## Every prompt

| Prompt | Screen | Gets | Rules enforced in code |
|---|---|---|---|
| `SYSTEM`, `stylist.server.ts` | Style report: palette, outfits, "Worth adding next" | `STYLIST_CRAFT`, `clientBrief`, `tasteBrief`, `wardrobeGaps`, 80 `pieceLine`s, photo | outfits that break a rule are dropped |
| `COMPLEXION_SYSTEM`, `stylist.server.ts` | background colouring read | `STYLIST_CRAFT`, photo | none |
| `SYSTEM`, `stylist-chat.server.ts` | Stylist chat | `STYLIST_CRAFT`, `SCORING`, `clientBrief`, `tasteBrief`, palette, colouring read, rating history, `wardrobeGaps`, 120 `pieceLine`s | none (free text) |
| `SYSTEM`, `rate-outfit.server.ts` | Rate my outfit | `STYLIST_CRAFT`, `SCORING`, `clientBrief`, `tasteBrief`, 80 `pieceLine`s, photo | none (a photo can't be checked by name) |
| `SYSTEM`, `combo-feedback.server.ts` | Fitting-room score, Look rating | `STYLIST_CRAFT`, `SCORING`, `clientBrief`, `pieceLine`s | a rule break returns score 2 and the reason, without calling the model |
| `SYSTEM`, `tryon-note.server.ts` | captions under a render | `STYLIST_CRAFT`, `SCORING`, `clientBrief`, pieces, render | none |
| `OUTFIT_SYSTEM` / `SYSTEM`, `tagging.server.ts` | adding pieces | names must include the exact garment type, so the rules can read them | n/a |
| none, `studio-feed.ts` | Studio pairs, Shuffle | code only | only allowed bottoms, same tradition first |

## Buy options

Report "Worth adding next" items now carry:
- `fit`: the cut and size to look for, from measurements.
- `search`: a precise query; "Shop it" uses it.
- `pairsWith`: owned pieces it completes.

Buys are ranked by how many new outfits they unlock, and fill empty categories first. Reports saved earlier don't have these fields until they're regenerated.
