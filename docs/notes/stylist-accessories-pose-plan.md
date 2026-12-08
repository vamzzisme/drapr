# Stylist rules, accessories, back and pose: feasibility and plan

_Written 2026-12-05. Plan only: nothing here is built. Prices were read from live pricing pages on 2026-12-05; anything marked **unverified** was not confirmed on a page._

## The short version

| Feature | Verdict | Cost per use | First step |
| --- | --- | --- | --- |
| 1. Stylist with real rules | Very doable on today's stack. No new provider. | About $0.0004 to $0.001 more per stylist call (bigger prompt) | Add `tradition` and `kind` to garments, plus a rules file that filters pairs |
| 2. Accessories shown well | Doable. The weak part is the input photo, not the model. | Close-up drape on flux-2-klein-4b: about $0.0004 | "Detail shots" (face, wrist, feet) as body photos, drape on those |
| 3a. Back view | Doable with no identity risk if the user uploads a back photo | Same as a normal drape, about $0.0014 | `view` on body photos; drape onto the back photo |
| 3b. Pose edits | Possible, but every generative option redraws hands and clothes. Unproven. | klein-4b about $0.0014; Qwen Edit 2511 on fal about $0.024; FASHN Edit $0.075 to $0.225 | A 10-photo bake-off before any build |
| 4. Add many pieces from one laid-out photo | Doable. Most of the flow already exists for worn looks. Clothes must be laid flat and apart; nothing is saved until the user okays each piece. | About $0.001 per photo to detect on Gemini Flash; $0 for cut-outs in the browser | Laid-out-photo prompt plus a per-piece OK gate on the existing `autoTagOutfit` flow |
| 5. Live video draping | Real live try-on exists only as a paid API (Decart). Too costly for the free pool. | Decart $0.02 a second ($1.20 a minute); a 5 s clip of a finished drape $0.075 to $0.50 | Short clip of a finished drape as a paid extra; live mode later |

Build order: **1, 4, 3a, 2, 3b, then 5** (reasons at the end).

---

## What Drapr has today (read from the code)

- **One shared brief.** `STYLIST_CRAFT` and `SCORING` in `src/lib/stylist-craft.ts` go into five prompts: `stylist.server.ts` (report and colouring read), `stylist-chat.server.ts` (chat), `rate-outfit.server.ts` (photo rating), `combo-feedback.server.ts` (live fitting-room score) and `tryon-note.server.ts` (fit note on each render). It is all colour, face and build. There are no pairing rules and nothing about Indian wear.
- **Garments can't tell a kurta from a shirt.** `garment_category` is `tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery, watches, accessories`. `garment_occasion` is `casual, work, formal, party, sport, travel, loungewear`. A kurta is a `tops` row and chinos are a `bottoms` row, so nothing in the data says they clash. `fit_for` and `profiles.dresses_as` (migration 0004) are the only other filters.
- **Suggested pairs ignore style.** `studio-feed.ts` pairs each top with the first bottom not yet rendered. That is exactly how "kurta + chinos" gets suggested.
- **The chat and report pick pieces freely.** The model chooses from the wardrobe list and names them (`PIECES:` line in chat; `outfits[].pieces` in the report). Nothing checks the picks afterwards.
- **Taste signals that already exist:** `garments.is_favourite`, `tryon_jobs.is_saved`, every drape in `tryon_jobs`, saved looks (`outfits`), `outfit_ratings.score`. **Missing:** "I wore this" and "not for me" (skip).
- **Colouring read** (opt-in, `appearanceRead`) already stores undertone, depth, contrast, season, face shape, build, body shape, and `flatter`/`avoid` shades with hex codes.
- **Draping:** klein-4b takes the person plus up to 3 pieces per pass, references shrunk to 504 px (`KLEIN_INPUT_EDGE`), output about 768x1024 (4 tiles). Accessories already have a slot and placement words in `KLEIN_SLOT`. The free engine's extra pieces go through the in-browser Qwen-Image-Edit-2511 Space (`edit-pass.ts`). `face-paste.ts` puts the real face back with MediaPipe landmarks.
- **Photos are capped at 1400 px** on the long edge (`image-compress.ts`). In a full-length shot, the face, a wrist or the feet are only about 100 to 200 px. That limits feature 2.

## Prices used in this plan (read 2026-12-05)

| What | Price | Source |
| --- | --- | --- |
| Workers AI free allowance | 10,000 neurons a day, then $0.011 per 1,000 neurons (Workers Paid) | developers.cloudflare.com/workers-ai/platform/pricing |
| flux-2-klein-4b | $0.000059 per input 512² tile, $0.000287 per output 512² tile | same |
| flux-2-klein-9b | $0.015 first MP, $0.002 each further MP, $0.002 per input MP | same |
| flux-2-dev | $0.00021 per input tile per step, $0.00041 per output tile per step | same |
| Workers AI vision LLMs | mistral-small-3.1 $0.351 in / $0.555 out per M tokens; llama-4-scout $0.27 / $0.85 | same |
| Workers AI embeddings | bge-m3 $0.012 per M tokens; embeddinggemma-2 $0.0017 per M tokens | same |
| Gemini 3.1 Flash-Lite (text) | $0.25 in / $1.50 out per M tokens; free tier exists | ai.google.dev pricing (**read through a summary; re-check exact numbers**) |
| Gemini image ("Nano Banana 2 Lite", `gemini-3.1-flash-lite-image`) | $0.0336 per 1K image; no free tier | same (**summary-read**) |
| Gemini image (`gemini-3.1-flash-image`) | $0.067 per 1K image | same (**summary-read**) |
| Qwen Image Edit 2511 on fal | $0.03 per megapixel | fal.ai/models/fal-ai/qwen-image-edit-2511 |
| Qwen Image Edit 2511 Multiple Angles on fal | $0.035 per megapixel, azimuth and elevation controls | fal.ai/models/fal-ai/qwen-image-edit-2511-multiple-angles |
| FLUX.2 [dev] Edit on fal | $0.012 per MP in and out | fal.ai/models/fal-ai/flux-2/edit |
| FASHN API | $0.075 a credit (100 minimum). Try-On Max and Edit: 1 to 3 credits at 1K (fast/balanced/quality) | fashn.ai/pricing, docs.fashn.ai |

**What one drape costs today**, from those numbers: 4 output tiles × $0.000287 + up to 4 input tiles × $0.000059 ≈ **$0.0014**, about 126 neurons. So the free 10,000 neurons cover about **79 drapes a day across all users**. After that it is paid. This fits the $0.001 to $0.002 you measured.

---

## 1. Stylist and recommendations with real fashion rules

### Where it should live: both, split by kind of rule

1. **Hard rules in code, applied before any model sees the candidates.** Things that are simply never right ("kurta never with chinos", "no sneakers with a saree for a wedding") must not depend on a prompt being obeyed. Filter the candidate pairs first, then check what the model returns afterwards.
2. **Soft knowledge in the prompts.** "What suits whom" (undertone, face shape, frame shape) is judgement, not a yes/no. It belongs in the brief the model reasons with, next to `STYLIST_CRAFT`.

A database table and admin page for the rules is not needed yet. You can already edit files through Lovable or git. A file is versioned, can be reviewed and can be unit-tested. Move the rules to a table only when someone other than you needs to edit them.

### 1a. Garment data the rules need (one migration)

Add two columns to `garments`, filled by the tagger that already runs (`tagging.server.ts`, Flash-Lite). This adds no extra model calls.

- `tradition`: `western | indian | fusion`
- `kind`: a fixed list of subtypes that is longer than the category, for example `shirt, t-shirt, polo, kurta, short-kurta, kurti, sherwani, nehru-jacket, blazer, saree, lehenga, anarkali, salwar-suit, chinos, jeans, trousers, churidar, salwar, palazzo, dhoti-pants, patiala, skirt, juttis, mojaris, kolhapuris, sneakers, loafers, heels…`

Keep `kind` as text with a CHECK constraint, not an enum, so the list can grow without an enum migration. Existing pieces get filled in by one backfill run of the tagger (about $0.0001 per piece on Flash-Lite, **estimate**). After the DDL, run `neon data-api refresh-schema` (see MISTAKES.md).

### 1b. The rules file you write: `src/lib/style-rules.ts`

Plain data, no logic:

```ts
// never: these never go together, in any setting
{ a: "kurta", b: "chinos", verdict: "never", why: "A kurta wants a straight or tapered ethnic bottom; chinos read office-casual." }
// only: allowed only in these settings
{ a: "kurta", b: "jeans", verdict: "only", occasions: ["casual", "travel"], why: "Fusion casual: fine for a day out, wrong for a function." }
// prefer: the best matches, used for ranking
{ a: "kurta", b: ["churidar", "salwar", "dhoti-pants", "straight-trousers"], verdict: "prefer" }
```

Rules can also key on `tradition` (indian top with western formal bottom: `never` for formal) and on `occasion`. One small function, `checkPair(pieces, occasion) → { ok, broken: Rule[] }`, reads this file. Unit tests in `tests/unit/` cover the examples you care about most, starting with kurta + chinos.

### 1c. The knowledge base you write and keep adding to: `docs/style-knowledge/*.md`

Short Markdown files:

- `pairing.md`: why the rules exist, by occasion and garment family
- `colour.md`: undertone, depth and contrast
- `face-and-frames.md`: necklines, collars and earrings by face shape; spectacle frame shapes by face shape
- `indian-wear.md`: dupatta drape, kurta length against height, saree borders and pleats against build, juttis versus kolhapuris

Import them as strings (Vite `?raw`). Put only the **sections that match the client** into each prompt. If their read says warm undertone and oval face, the prompt gets the warm-undertone section and the oval section, not the whole base. That keeps each prompt about 1 to 2k tokens bigger, about $0.0003 to $0.0005 per call on Flash-Lite or about $0.001 on Flash. You don't need embeddings or a vector search until the base grows past about 20k tokens. When it does, `embeddinggemma-2` on Workers AI costs $0.0017 per M tokens.

The face and frame sections only apply when the colouring read is switched on. Without the opt-in, the prompt gets the general rules only (P12 stays true).

### 1d. Learning each user's taste (no ML)

Add one table, `style_events (closet_id, garment_ids uuid[], kind text, created_at)`. `kind` is one of `worn`, `skipped` or `disliked`. It comes from two new buttons, "Wore it" on a look or drape and "Not for me" on a suggested pair or stylist outfit. Everything else is already stored.

A per-closet affinity score is computed by one SQL query when it's needed (no cache at first):

`affinity(piece) = 3·saved + 3·worn + 2·favourite + 1·draped + (rating − 5)/2 − 2·skipped`

From it, build:

- **Ranking:** after the hard filter, order candidate pairs by the summed affinity of their pieces and by how well each piece's colour matches the client's `flatter` shades, minus the `avoid` shades. The hex codes are already stored.
- **A short taste note in prompts**, for example: "Often saves: olive kurtas, straight churidars. Skips: bright yellow, slim chinos." This is at most 3 lines.
- Later: "never suggest X to me" from the chat, stored as a personal `never` rule in the same shape as 1b. Skipped for now; add it when users ask.

All of this stays in the user's own closet. It must be added to the data export and deleted with the account (`account-data.server.ts`). It is not used for training anything, so the "no training on your photos" promise stays true.

### 1e. How it reaches every place that suggests something

| Place | Change |
| --- | --- |
| Suggested pairs, `studio-feed.ts` | Drop pairs that fail `checkPair`; rank the rest by affinity. This is the place the kurta + chinos pair appears today. |
| Style report outfits, `stylist.server.ts` | Ask for 5 outfits and drop any that break a rule (match piece names back to garments with the existing `matchPieces`); show the top 3 or 4. |
| Chat, `stylist-chat.server.ts` | Add the relevant rules and knowledge sections to the system prompt. Check the `PIECES:` line after the reply. If it breaks a rule, add one line under the reply ("Heads-up: kurta + chinos breaks the pairing rules; try churidar") rather than paying for a second model call. |
| Live combo score, `combo-feedback.server.ts` | Run `checkPair` first. If a `never` rule breaks, put it in `clashes` with its `why` and cap the score at 4, with no model call. Otherwise send the matching rules as facts. |
| Photo rating and fit note, `rate-outfit.server.ts`, `tryon-note.server.ts` | Same rules and knowledge in the prompt. The model reads the photo, so no hard filter is possible here. Tell it to mark any broken rule as a clash. |
| `STYLIST_CRAFT` | Add one line saying Indian, western and fusion wear have their own pairing logic, and that named rules override taste. |

### Risks

- **Wrong tags break the rules.** If the tagger calls a kurta a shirt, the filter can't see it. Show `kind` in the garment dialog so the user can fix it, and test the tagger on 30 real Indian-wear photos before trusting it.
- **Rules that are too strict feel preachy.** Use `only` and `prefer` for anything that is taste and not a real error. Fusion is common in India (kurta with jeans is normal for casual wear).
- **Cost and latency:** about +1 to 2k input tokens a call and no extra calls. Negligible.
- **Privacy:** no new data leaves the stack. Taste events are first-party and deletable.

### Small test that proves it

1. Unit test: a fixture wardrobe (kurta, chinos, churidar, jeans, oxford shirt). `studio-feed` never returns kurta + chinos, and returns kurta + churidar first.
2. Prompt eval: 20 fixed chat questions ("what goes with my green kurta for a wedding?"), run against the current prompt and the new one. Count rule breaks from the `PIECES:` line. Pass: zero `never` breaks with the new prompt.

---

## 2. Accessories shown well

### The real problem

A full-length photo capped at 1400 px leaves an earring a few pixels wide. klein-4b then sees that photo shrunk to 504 px. No model can place a stud convincingly on a 50 px face. The fix is **better input pixels**, not a bigger model.

### Capture: "detail shots"

Add `view` to `body_photos`: `front | back | side | face | hands | feet`. Adding a photo would show three optional prompts: "a close-up of your face and neck, chin level, hair off the ears", "your wrist, palm down", "your feet and lower legs, standing". These are ordinary body photos: same storage, same EXIF strip, same deletes.

**Fallback crop** when there is no detail shot: cut the region from the full-res original with MediaPipe in the browser. The Face Detector is already loaded in `face-paste.ts`, and the Hand Landmarker and Pose Landmarker are in the same `@mediapipe/tasks-vision` package (wrists and ankles). Label the result as lower quality, because the crop is still only about 150 to 300 px.

### Draping onto a detail shot

1. **flux-2-klein-4b on the detail shot (recommended first).** It's the engine we already use, so no new key and no new privacy question. One 512² output tile plus 2 input tiles ≈ **$0.0004**, about 37 neurons. The accessory placement words already exist in `KLEIN_SLOT` and `edit-pass.ts`.
2. **In-browser Qwen-Image-Edit-2511 Space** (`edit-pass.ts`). Free, but it spends the user's own ZeroGPU quota (about 2 minutes a day anonymously, per the comment in that file) and depends on a hobbyist's Space (roadmap A7).
3. **FASHN Try-On Max.** It is the only API that names "shoes, hats, jewelry, bags" in its docs. It costs 1 to 3 credits = **$0.075 to $0.225**, which is 50 to 150 times the cost of klein. FASHN says it doesn't train on customer content, deletes outputs after 3 days, and keeps request records until you ask legal@fashn.ai. That is a new processor to name in the privacy page.
4. **Gemini image** (`gemini-3.1-flash-lite-image`, about $0.0336 per image, **summary-read**) through the existing `runGemini`. Google's docs allow up to 10 object references and 4 character references on the 3.1 image models. This needs the paid `GEMINI_IMAGE_API_KEY`, which is not set in production.

### How to show it

Show **detail cards** next to the main render (face with earrings, wrist with watch, feet with shoes) instead of pasting them back into the full-body image. Pasting back means matching scale, light and seams, and that's where these things look fake. The cards also make a better share image. Pasting back into the full render can come later if users ask for one image.

### Risks

- **Identity drift on the face shot.** klein redraws the face. Run `face-paste.ts` on the face detail too. It works best on exactly this kind of frontal close-up.
- **Privacy:** a face close-up is the most sensitive photo in the app. Keep it on Workers AI (the code comment says no retention or training; **not re-verified this session**). Don't send it to fal or FASHN without naming them in the privacy page.
- **Cost:** about $0.0004 per detail on klein. Count detail drapes against the daily free cap, maybe at a third of a drape each.
- **Latency:** one more klein call, a few seconds (**unverified, measure it**). Run the detail cards after the main render, in parallel with each other.

### Small test

Take 5 people × 3 accessories (studs, a watch, juttis), each draped two ways: (a) on the full-length photo, as today, and (b) on a detail shot with klein-4b. Score each blind 1 to 5 for "looks really worn". Pass: (b) beats (a) by 1.5 points or more and identity holds after face-paste.

---

## 3. Back draping and pose edits

### 3a. Back view

**Option A (recommended): drape onto a back photo the user takes.** Body photos get `view = back`. The Try on picker lets you choose it. klein-4b drapes onto it like any other photo. There's no face in the photo, so there's no face drift and no face-paste (skip it when no face is detected). The body and pose are real. Cost: one normal drape, about **$0.0014**.

The weak point is that the garment's back is unknown unless the user photographs it. Add an optional "back photo" to garments (`back_image_key`). Without one, the model guesses (plain back, same colour). Mark those renders "back guessed".

**Option B: turn a front render around.**

- Qwen-Image-Edit-2511 with the Multiple Angles LoRA (Apache-2.0, `fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA`). Its card lists a "back view" among its 96 camera positions, trained on Gaussian-splat renders. On fal it costs **$0.035 per MP ≈ $0.028** at 768x1024. A free ZeroGPU Space exists (`linoyts/Qwen-Image-Edit-Angles`; its inputs were **not verified**).
- FASHN Edit: the docs say it can "change poses or viewpoints". 1 to 3 credits, $0.075 to $0.225. The back view is not stated.
- klein-4b with a "back view of the same person" prompt: about $0.0014, quality **unverified**.

Every Option B invents the back of the hair, the body and the garment. Use it only as a labelled "AI guess", never as the default.

### 3b. Pose edits (hand on waist, hand in pocket, feminine poses)

**Option A (recommended first): the user's own posed photos.** "Add a pose" is just another body photo, labelled with the pose. Draping onto it gives real hands, real body and zero drift, at the normal drape price. This answers most "show me with hand on hip" requests for free, and the user decides which poses exist.

**Option B: generative pose change on a finished render.** None of the pages I read claims a pose change that keeps identity:

| Model | Cost per edit (768x1024) | What its docs say | Runs on |
| --- | --- | --- | --- |
| flux-2-klein-4b | about $0.0014 | Multi-reference editing; no pose claim | Workers AI (today's stack) |
| Qwen-Image-Edit-2511 | about $0.024 (fal $0.03/MP); free via ZeroGPU Space | "Improved character consistency", "mitigate image drift"; pose not mentioned | fal (new key) or the in-browser Space path we already use |
| FASHN Edit | $0.075 to $0.225 | "Change poses or viewpoints" | New provider |
| Gemini 3.1 flash image / flash-lite image | about $0.034 to $0.067 (**summary-read**) | Pose by prompt; "for complex poses, include a reference image of the selected pose" | Existing `runGemini`, needs the paid image key |

Then run `face-paste.ts` on the result. It fixes the face when the head stays roughly frontal, but **nothing fixes the hands or the clothes**. A pose change redraws how the garment folds, and pockets and dupattas move. Assume every Option B result looks AI-made until the bake-off shows otherwise.

**Guard:** offer a **fixed pose list** (hand on waist, hand in pocket, arms crossed, walking, over the shoulder, hand on hip, sitting), never free text. That makes results repeatable and blocks requests to turn a photo into something suggestive. That matters because anyone can upload any photo of a person.

### Risks (3a and 3b)

- **Identity drift:** none in 3a Option A. High in 3b Option B: hands, body proportions and garment details change. Face-paste helps only the face.
- **Privacy:** fal and FASHN are new processors. FASHN's retention is listed above; fal's data policy is **unverified**. The in-browser Space sends the photo to a third-party Hugging Face Space, the same exposure the edit pass has today.
- **Cost:** 3a costs a normal drape. With 3b on fal or FASHN, one pose costs 17 to 160 times a drape. On a free pool that has to be a paid or very limited feature.
- **Latency:** fal and FASHN are hosted queues, timing **unverified**. ZeroGPU Spaces can queue for minutes.

### Small test

1. **3a:** 5 people take a back photo. Drape the same 3 outfits on it with klein-4b. Pass: the garment colour, length and fit read as the same outfit as the front render in 4 out of 5 people.
2. **3b bake-off:** 10 front renders × 2 poses (hand on waist, hand in pocket) × 4 engines (klein-4b, Qwen 2511 via the Space, FASHN Edit, Gemini flash-lite image), with face-paste after each. Score blind for face likeness, hands and garment fidelity. About $10 in all, mostly FASHN. Pass: one engine scores at least 4/5 on all three in 8 out of 10. If none does, ship only Option A.

---

## 4. Add many pieces from one laid-out photo

The user lays several clothes **flat on a surface** (bed, floor, table), unfolded, with a little space between them, and takes one photo. Drapr finds each piece. **Nothing is added until every piece is clearly detected and the user has okayed it.**

Shelves and folded stacks are out of scope. A folded piece shows too little to tag well or to drape from, and pieces in a stack overlap. If the photo looks like a shelf or a stack, Drapr asks for a laid-out photo instead of guessing.

### Most of this already exists

`autoTagOutfit` in `src/lib/tagging.server.ts` already asks the chat model for every piece in a photo, with tags and a `box_2d` box for each (normalised 0 to 1000, the format Gemini's docs describe). `garment-dialog.tsx` then runs `cutPieces` (segformer clothes plus BiRefNet, in the browser) to give each piece its own picture. It shows the list with "untick anything you don't own" and saves them all with `addGarmentBatch`. Today this flow is built for **one person wearing a look** and keeps at most 8 pieces.

### What changes

1. **Capture guidance.** One extra button, "Add several pieces". Before the camera opens, it shows one line and a sample picture: "Lay them flat, unfolded, not touching, on a plain surface. Up to 8 at a time." Eight is the cap `autoTagOutfit` already has, and it keeps each piece a usable size in a 1400 px photo.
2. **A second prompt for laid-out photos.** It asks for every garment lying flat, with the same tags plus `kind`, `tradition`, and a check on each piece: `clear: true | false` and, when false, why (`overlapping`, `cut off by the frame`, `folded`, `too small`, `blurry`). It also returns a photo-level `layout: laid_out | stacked | worn | other`.
3. **Gate 1: the photo.** If `layout` is not `laid_out`, or no piece is `clear`, nothing goes to the list. The user sees "Spread them out flat and apart, then retake", with the reason. It never falls back to guessing.
4. **Gate 2: each piece.** The review list (it already exists, with "untick anything you don't own") changes in three ways:
   - Pieces come in **unticked**. The user ticks each one to say "yes, this is right" after looking at its cut-out and tags. "Save" stays disabled until at least one piece is ticked, and only ticked pieces are saved.
   - A piece marked not `clear` shows its reason and **can't be ticked**. The user can retake, or add that piece on its own through the normal single-piece flow.
   - Every tag stays editable before saving, as it is today.
5. **Cut-outs.** Clothes laid flat on a plain surface are the easiest case for BiRefNet. It outlines "the thing in the photo", and here each crop holds one garment on a background. Use the existing `cutPieces` on each box crop. Segformer, which was trained on worn clothes, may do worse on flat pieces (**unverified, test it**). If the cut-out fails, show the box crop and let the user decide.
6. **Possible duplicates.** The existing dHash check (`image-fingerprint.ts`) only catches the *same* photo. To start, flag a possible duplicate when `kind` and colour match a piece the user already has, and let the user decide. Later, if that isn't good enough: `embeddinggemma-2` on Workers AI takes images (about 260 tokens each, $0.0017 per M tokens, so effectively free) and can compare a crop with existing pieces.

A piece laid out flat and unfolded is about as good as a product flat-lay photo, so these pieces can go straight to Try on. No "needs a proper photo" step is needed.

### Models and cost

| Option | Cost per wardrobe photo | Notes |
| --- | --- | --- |
| Gemini Flash through the existing `chatJson` chain (recommended) | About $0.001 (**estimate**: one image plus about 1.5k output tokens) | Already in the stack. Google's docs describe boxes and, from Gemini 2.5 on, masks. Whether the mask format is a PNG or a polygon is unclear in the docs (**unverified**). |
| Mistral Small 3.1 / Llama 4 Scout on Workers AI (the existing fallback) | Under $0.001 | Box quality is **unverified**. Workers AI has no dedicated detector (no DETR in the catalog). If this fallback answers, still apply both gates. |
| SAM 3 on fal | $0.005 a call, text prompt ("shirt"), up to 32 masks | Clean masks, but it's a new provider and the full room photo goes to it. Only if the crops are too poor. |
| SAM 3 in the browser | $0 | Only third-party ONNX exports exist, and SAM 3's licence is "other" (**unverified**). Not now. |

### Risks

- **A model says a piece is `clear` when it isn't.** The user's tick is the real gate, so a wrong `clear` costs one bad tick at worst. Unit-test that unticked or not-`clear` pieces are never sent to `addGarmentBatch`.
- **Missed pieces** (two kurtas touching read as one). The user sees the boxes over the photo and can retake. A "missed one? draw a box" action can come later if people ask.
- **Long pieces don't fit** (a saree or dupatta laid out is several metres). Tell the user to add those one at a time, half-folded lengthwise, through the single-piece flow.
- **Privacy:** the photo shows part of a room. Strip EXIF as for every upload, store **only the okayed crops**, and don't keep the full photo.
- **Cost:** about $0.001 a photo, plus a retake now and then. Count it against a daily limit (for example 10 photos a day) so one user can't run through the shared Gemini quota.
- **Latency:** one model call plus in-browser cut-outs for up to 8 pieces. Show the boxes and tags first and fill in the cut-outs as they finish. The user can't tick a piece until its cut-out is shown.

### Small test

Take 10 laid-out photos with 3 to 8 pieces each: kurtas, shirts, trousers, a lehenga skirt, a couple of pieces touching on purpose, one piece cut off by the frame. Add 3 photos that should be refused: a shelf, a folded stack and a worn look. Pass:
- Every clearly laid-out piece is found, with `kind` right on at least 80%.
- The touching and cut-off pieces come back not `clear`.
- All 3 bad photos get "spread them out and retake".
- Nothing is invented, and nothing is saved without a tick.

---

## 5. Live video draping

### What exists (read 2026-12-05)

| Option | What it is | Cost | Fit for Drapr |
| --- | --- | --- | --- |
| **Decart Lucy VTON 3.6, realtime** | Live camera video over WebRTC, with a browser SDK (`@decartai/sdk`). Dresses people "in live or recorded video with text prompts, garment images, or both". 720p; the homepage says 30 fps for Lucy 2.5. | **$0.02 a second** ($0.04 in fast mode). A 1-minute session is $1.20, about 850 drapes. | The only real live try-on found. Latency and data retention are **not published** on the pages read. |
| Decart Lucy VTON, recorded video | Try-on applied to an uploaded video | $0.04 per generated second | A 10 s clip is $0.40 |
| **Animate a finished drape** (FASHN image-to-video) | A 5 or 10 s clip from one still image; experimental | 5 s at 480p = 1 credit ($0.075); 720p = $0.225; 1080p = $0.45 | Cheapest video. The person and clothes come from the drape we already made. |
| Veo 3 Fast image-to-video on fal | Same idea, a clip from a still | $0.10 a second without audio (a 5 s clip is $0.50) | Pricier than FASHN, no try-on focus |
| Kling 2.1 on fal | A clip from a still | about $0.25 to $0.28 for 5 s | **Deprecated** on fal. Skip. |
| AR overlay in the browser (MediaPipe Pose Landmarker) | 33 body points and a person mask, live, free | $0 | It can only stretch a flat cut-out over the body. That's the "pasted rectangle" look the retired mock had. Not worth building. |
| Snap Camera Kit (web) | AR lenses in web apps | Pricing and garment lenses **unverified** | Lenses are made per garment in Lens Studio, so it can't use a user's own wardrobe photos. Skip. |

### Recommendation

1. **First: a "Bring it to life" clip of a finished drape.** Use FASHN image-to-video at 480p, 5 s ($0.075). It's a paid extra or comes out of a small weekly allowance, never the free daily pool. The input is a drape the user already likes, so the clothes and the face are known. Check the first and last frames with face-paste-style landmarks only if drift shows up in the test.
2. **Later: a live mirror with Decart,** for paid users only and with a hard limit on session length (for example 30 s, $0.60). Mint a short-lived client token on the server; the docs say tokens expire after 60 seconds by default. Read Decart's privacy terms first. Live camera video of a person is the most sensitive data Drapr would ever send out, and it has to be named in the privacy page.

### Risks

- **Cost:** live video costs about 850 drapes a minute. It can't come from the free pool at all.
- **Identity and clothes drift:** video models redraw every frame. Faces and prints can shift during a clip (**unverified for both vendors**). Keep clips short.
- **Privacy:** new processors (FASHN, Decart) and moving video. Retention: FASHN's outputs are deleted after 3 days and they say they don't train on customer content. Decart's terms were **not read**.
- **Latency:** clips take a while to render (**unverified**, measure it). Live latency on Decart is **not published**.

### Small test

1. **Clip:** 10 finished drapes → FASHN 480p 5 s (about $0.75 in all). Pass: the face and the garment's colour and pattern hold through the clip in 8 out of 10.
2. **Live:** one 30 s Decart session per person for 3 people ($1.80) with 2 garments each: a kurta and a printed shirt. Note the lag you can feel, whether prints stay steady, and whether the face stays the person's.

---

## Build order and why

1. **Stylist rules (feature 1).** This fixes a visible wrong answer that exists today. It's cheap, needs no new provider and no image work, and the `kind` and `tradition` tags make the other features smarter too (for example, juttis go with a kurta).
2. **Add several pieces from one laid-out photo (feature 4).** It reuses the existing look-reading flow and the new `kind` tag. It's the fastest way to fill a wardrobe, and every other feature needs a full wardrobe first.
3. **Back view, Option A (3a).** It needs one column and a picker change. It reuses the drape exactly, and there's no identity risk.
4. **Accessory detail shots (feature 2).** The same `view` column from step 3, plus detail cards. Run the small test first.
5. **Pose edits (3b).** Ship Option A (posed photos) together with step 3, since it's the same thing. Build Option B only if the bake-off passes.
6. **Video (feature 5).** Clips of finished drapes first, as a paid extra. Live mode only once there are paying users. Neither belongs in the free pool.

## First step to take

One migration plus one file, with no UI change beyond the garment dialog:

1. Add `garments.tradition` and `garments.kind`, extend the tagger prompt to fill them, and refresh the Data API schema.
2. Write `src/lib/style-rules.ts` with your first 20 to 30 rules (start with kurta, saree and Anarkali pairings) and `checkPair`, with the kurta + chinos unit test.
3. Apply `checkPair` in `studio-feed.ts` (the place the bad pair shows up today).

That alone stops "chinos with a kurta" in suggested pairs. Then roll the rules out to the chat, report and combo score in the order of the table in 1e.

## Not verified in this study

- Exact Gemini image and text prices: the pricing page was read through a summary. Re-check before budgeting.
- Workers AI max input size for the flux-2 models: the docs don't state it. Drapr's 504 px limit comes from the code comment, not the docs.
- Workers AI and fal data-retention terms (only FASHN's were read).
- Whether any model keeps hands and clothes through a pose change. Only the bake-off can answer this.
- `linoyts/Qwen-Image-Edit-Angles` inputs and outputs (the Space UI didn't load in the fetch).
- Latency figures for every option.
- How reliably the chat models find laid-out pieces and mark overlapping ones not `clear`; how well segformer and BiRefNet cut out flat pieces (feature 4 test).
- Gemini's segmentation mask format (the docs say both PNG and polygon).
- Decart's latency and data retention; how faces and prints hold up in Decart and FASHN video.
- Snap Camera Kit pricing, and SAM 3's licence.
