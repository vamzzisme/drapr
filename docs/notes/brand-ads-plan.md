# Drapr brand ad spaces: plan

_Written 2026-12-05. Plan only: nothing here is built and no affiliate account exists. Terms were read from live pages on 2026-12-05. **Unverified** means not confirmed on a primary page. This is not legal advice: the DPDP and ASCI points should be checked by a lawyer before anything personalised ships._

## The short version

- **Start with affiliate links, not ads.** Drapr already has "Shop it" buttons (stylist buy list, palette pairings) that go to Google Shopping, and shared looks link to each piece's shop page. Pointing those at Myntra/Ajio/Amazon through an affiliate network earns 3.75% to 9% of a sale with no brand to sell to and no new data use. One sale of a ₹1,500 kurta earns about ₹55 to ₹110, which pays for **450 to 900 drapes** at ₹0.12 each.
- **Then one sponsored slot: a brand piece you can drape.** "Try this on, free, Sponsored by X" in suggested pairs. It is the only ad unit no Indian network can sell, because nobody else can put the garment on *your* photo. Price it **per drape**, and the drape doesn't use the user's free allowance: the brand pays for it.
- **Targeting stays contextual until the law and the privacy page catch up.** Match ads to the piece on screen and the occasion, not to a stored profile. Never use photos or the colour read for ads. Profile targeting (wardrobe, saves, ratings) needs a new opt-in, an 18+ check, and a privacy-page rewrite, because today's page says Drapr does not "share it for advertising" and has "no advertising trackers".
- **Hard rules:** every sponsored item is labelled "Sponsored" (an ASCI-allowed label), passes the same fashion rules as wardrobe pieces (no chinos with a kurta), never appears in the stylist's own words, never changes a score, and brands only ever get counts. Leads only with a per-brand tap from the user.

## 1. Where ads can live without hurting trust

What exists today (read from the code):
- `src/components/atelier/style-notes.tsx`: the stylist's buy list, each with a **"Shop it"** button → `shopUrl()` in `src/lib/colour-shades.ts`, a Google Shopping search (`google.com/search?tbm=shop&q=…`). Drapr earns nothing.
- `palettePairings()` in the same file: up to four "olive trousers"-style searches in the client's palette shades. Its `PAIRS_WITH` map is western-only (`tops → trousers`, `footwear → chinos`), so a kurta gets "trousers" today. Fix it with the `kind`/`tradition` columns from the stylist plan before any money rides on it.
- `src/lib/share.server.ts` / `src/routes/look.$slug.tsx`: shared looks show each piece's `source_url` as a shop link.
- `src/lib/import-garment.server.ts`: link import stores `source_url` and `retailer` (cleaned by `cleanBrand()` in `src/lib/brand.ts`).
- `studio-feed.ts` suggested pairs: wardrobe-only, top + first unrendered bottom.

| Placement | Trust risk | Verdict |
|---|---|---|
| **Affiliate "Shop it" / "Shop similar"** on stylist buy list, palette pairings and try-on results | Low. The user asked "where do I buy this". Must say a commission may be earned. | **v1.** Same buttons, new destination, a small "Drapr may earn a commission" line. |
| **Drapeable brand piece** ("Try this on") as one card in suggested pairs or under a result | Low to medium. It's useful and clearly a different card. Risk is if it crowds out the user's own clothes. | **v1, one slot.** Max one per screen, always after the organic pairs, labelled. |
| **Coupon card** attached to a sponsored or affiliate piece | Low if it's a real discount. | v2, with the brand slot. |
| **Sponsored piece inside the stylist's answer** ("goes with your kurta: Brand X churidar") | **High.** A paid item in the stylist's own voice is a disguised ad (see §2). | **Not in the text, ever.** The stylist picks a *kind* ("an off-white churidar"); a separate labelled card below may show a sponsored one that matches that kind. |
| **Sponsored items in scores** (fit note, outfit rating) | Very high: it breaks the stylist's honesty. | **Never.** Scoring prompts never see sponsor status. |
| **Rewriting the user's imported Myntra link** to an affiliate link | Medium. It's their link; silent rewriting feels sneaky. | Only with the disclosure line, and only on click. Ask Vamshi (Q5). |
| Banners, interstitials, "watch an ad for drapes" | High, cheapens the product; rewarded ads clash with networks' rules (Ajio disallows incentive traffic). | No. |

**Fashion rules apply to ads too.** A sponsored piece is just a candidate pair. It goes through `checkPair()` from the stylist plan (`src/lib/style-rules.ts`, not built yet) like any wardrobe piece, so no sponsor can buy "chinos with your kurta". This means **the stylist plan's step 1 (`tradition` + `kind` on garments and the rules file) must land before the sponsored slot**. Affiliate search links can go first, since they only replace a URL.

**Ranking rule:** sponsored never outranks organic. Show organic pairs first; the sponsored card fills one fixed slot only if it passes the rules for the piece on screen.

## 2. Targeting and the law

### What the privacy page promises today (`src/routes/privacy.tsx`)

- "We do **not** use advertising trackers." (Umami only, self-hosted, cookie-free.)
- "We do not sell your personal information or share it for advertising."
- Purposes listed: run Drapr, personalise styling, sign-in, share the free allowance, abuse prevention, fix problems, legal. **Advertising is not a listed purpose.**
- Colouring read is off unless turned on, used "never to judge your body, age or appearance"; turning it off deletes it.
- "Drapr itself does not use your photos or wardrobe to train AI models."
- "Not directed at children under 13."

### What can be used

| Data | For ads? | Why |
|---|---|---|
| The piece on screen, its `kind`/`tradition`/colour, the occasion the user picked | **Yes, contextual.** Computed per request, nothing stored about the user, nothing sent to the brand. | Same as a search result. Still needs one new line on the privacy page ("we may show sponsored pieces that match what you're looking at"). |
| Wardrobe history, saves, favourites, ratings, `style_events` (taste) | **Only with a new opt-in** ("Personalise brand picks"), off by default. | It's a new purpose. Under DPDP consent is purpose-specific, so the styling consent doesn't stretch to ads. |
| Colouring read (undertone, face shape, body shape) | **No.** | It's sensitive (body), opt-in for styling only, and the page promises it's for colours and cuts. Using it for ads would break that promise even with a new toggle. Revisit only if users ask. |
| Photos, renders, measurements | **Never.** | Biometric-adjacent; the promises cover them. |
| City (weather) | No. | Only used per request today and not stored. |
| Anything sent to a brand | **Counts only** (impressions, clicks, drapes, codes revealed, by day). | "We do not share it for advertising." Leads are the one exception, per user tap (§3.5). |

### DPDP Act 2023 and DPDP Rules 2025

- Rules notified **13/14 Nov 2025**. Board rules applied at once; consent-manager rule (Rule 4) **one year later (Nov 2026)**; notice, consent, security, children's rules (Rules 3, 5 to 16) **18 months later, about 13 May 2027** ([dpdpactindia.com timeline](https://www.dpdpactindia.com/timeline.html), [auditdpdp.com](https://www.auditdpdp.com/blog/dpdp-rules-2025-timeline/)). Secondary sources; the PIB PDF would not parse here.
- **Children:** the Act defines a child as **under 18** and Section 9(3) bars "tracking or behavioural monitoring of children or targeted advertising directed at children" (**from memory, unverified on the Act's text**). Rule 10 requires verifiable parental consent for a child's data ([Mondaq](https://www.mondaq.com/regulatory-update-notification-of-the-digital-personal-data-protection-rules-2025/1713500)). Drapr only says "not for under 13" and has no age check. **So any non-contextual targeting needs at least an 18+ declaration first**, and the privacy page's under-13 line is already short of DPDP's 18 for the May 2027 date.
- **Notice:** consent must be after a clear, itemised notice of the data and purpose (Rule 3). Practical: the "Personalise brand picks" toggle gets its own one-paragraph notice and a withdraw-anytime that deletes the derived ad profile.
- **Leads:** sharing a user's name/phone with a brand makes the brand a separate data fiduciary for that data. Needs its own consent per brand.

### Disclosure rules

- **ASCI** (code applies to apps and websites too): allowed labels are "#Advertisement, #Ad, #Sponsored, #Collaboration, #Partnership, #Employee, #Free gift". "No other labels can be used." The label must be "upfront and prominent, so that the consumer doesn't have to scroll" ([ASCI FAQ](https://www.ascionline.in/social/faqs/), read live). The FAQ is written for influencers; applying it to an app's own placements is my reading. Use **"Sponsored"** on brand cards and **"Ad"** nowhere else.
- **Affiliate links:** ASCI's "material connection" idea suggests a commission link needs disclosure too. Plan: a one-line "Drapr may earn a commission from shop links" near each "Shop it" group, plus a privacy/terms line. Whether "Sponsored" is required on each affiliate button is **unverified**; ask a lawyer.
- **CCPA Dark Patterns Guidelines 2023** (in force 30 Nov 2023): "disguised advertisement", ads made to look like other content such as user content or news, is a listed dark pattern; responsibility to disclose sits with the seller/advertiser ([Mondaq](https://www.mondaq.com/india/consumer-trading-unfair-trading/1398262/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-effective-30-november-2023), [Deloitte summary](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-gbt-the-guidelines-for-prevention-and-regulation-of-dark-patterns-noexp.pdf)). The official text didn't load (consumeraffairs.nic.in timed out). **A sponsored item in the stylist's own voice is the textbook case.** That's why it stays out of the text.
- A generated drape of a brand's garment on the user is an AI image. ASCI reportedly issued guidance on labelling synthetic content in ads (Sept 2026, **unverified**). The drape is the user's own render, not the brand's ad creative, but if a brand ever wants to reuse drapes in its own ads: no, never, without that user's separate consent.

## 3. The brand side

### 3.1 Affiliate networks and real terms (read live 2026-12-05)

| Network / program | Rate | Cookie / attribution | Payout | Rules that matter to Drapr |
|---|---|---|---|---|
| **Cuelinks → Myntra** ([page](https://www.cuelinks.com/campaigns/myntra)) | "Payout Upto 9% Per Sale"; marketing copy says 7.5% new / 3.75% existing user (category table locked behind sign-in) | **1 day**; "Last Click to Add to Cart attribution" | Validation 60 days from following month, payment 90 days after | Deeplinks yes, coupons yes, incentives yes, app tracking on (web, Android, iOS). No pop traffic, no Facebook/SEM ads. Not paid on Myntra Credits/gift cards. "Budget based campaign". |
| **Cuelinks → Ajio** ([page](https://www.cuelinks.com/campaigns/ajio)) | "Upto 10.80%"; page also says 4.5% to 5.4% and 4.5% to 10.4% (conflicting) | 1 day (page also says 2-day moving to 1-day) | Validation 45 days, payment 60 days after | **App tracking offline**, **native ads and social disallowed**, coupons only if on Ajio's site. A Drapr card may count as "native ads": ask Cuelinks. |
| **Amazon Associates India** ([page](https://affiliate-program.amazon.in/welcome/compensation)) | Nov 2026: Apparel & Accessories **5.63%**, Shoes 5.25%, Jewellery 4.90%, Watches 6%, Beauty 6.4%, other 5% | Not on the page (24 h is commonly quoted, **unverified**) | n/a | Direct program, no middleman cut. |
| **EarnKaro → Myntra** ([page](https://earnkaro.com/blog/how-to-earn-money-by-becoming-a-myntra-affiliate)) | 8% to 10% new, up to 4 or 5% old (page conflicts with itself) | 1 day | Confirmation 75 days; ₹10 min withdrawal | App tracking **No**. Built for individuals sharing links; whether an app may integrate is **unverified**. |
| Nykaa, Flipkart, Snitch | not checked | | | Nykaa/Flipkart are on Cuelinks/EarnKaro; D2C brands like Snitch usually run their own or via a network (**unverified**). |

Takeaways:
- **Cuelinks is the fit** for v1: one account, Myntra with app tracking and deeplinks, many Indian stores. Its own cut of the advertiser payout is **not on the page** (unverified).
- Cash lands **3 to 5 months** after a sale. Affiliate money can't fund anything quickly.
- 1-day cookies mean only same-day buyers count. Fine for "Shop it" right after a drape.
- The sub-ID Drapr attaches to a link must be a random click ID, never a closet ID or email (no personal data in URLs).

### 3.2 Pricing models for direct brand deals

| Model | What the brand pays for | Fit for Drapr | Rough price (**my estimate**, test it) |
|---|---|---|---|
| CPM | 1,000 views | Poor. Needs scale Drapr doesn't have; no network will buy it. | — |
| CPC | a tap to the brand's page | OK, easy to count, but click fraud and low intent. | ₹5 to ₹15 |
| **Cost per drape** | the user put the brand's piece on their own photo | **Best.** Unique to Drapr, highest intent short of a sale, cheap to run (₹0.12, ₹3 to ₹6 on a Studio engine). | ₹10 to ₹30 a drape |
| Cost per lead | a user tapped "Send my details to X" | Good for D2C/tailors/boutiques; heavy on consent. | ₹30 to ₹100 |
| Affiliate / CPS | a sale | Zero sales effort, but slow money and a 1-day window. | 4% to 10% via networks |
| Flat pilot fee | a month in the slot | **Easiest first deal**: one invoice, no metering disputes. | ₹5k to ₹20k/month for a small D2C brand |

Recommendation: **affiliate for the shop links; flat pilot fee, reported as cost-per-drape, for the first brand.** Move to true per-drape billing once there are 3+ brands.

### 3.3 Sign-up and catalogue

- **v1: no self-serve.** Vamshi signs a brand by hand and loads its catalogue.
- **Catalogue as CSV**, columns borrowed from the Google Merchant Center feed so brands already have them: `id, title, link, image_link, price, sale_price, brand, gender, colour, size`, plus Drapr's `kind` and `tradition` (if the brand leaves them blank, the existing tagger fills them, the same as a wardrobe piece). Images go through the existing import path (`import-garment.server.ts`), which handles WebP/extension-less shop images.
- Every piece needs a **flat-lay or ghost-mannequin image**: on-model shop photos copy the model's outfit (see MISTAKES.md, "Garment cut-outs silently never ran"). Reject on-model images or run the cut-out first.
- Later: a feed URL fetched daily, then a brand login.

### 3.4 Dashboard

- **v1:** a weekly CSV/email from Vamshi: per day, per piece: impressions, taps, drapes, saves of the drape, shop clicks, codes revealed. Built from one `ad_events` query on the owner board (roadmap item 9).
- **v2:** a brand login showing the same counts. No user rows, no photos, no drape images, ever. Hide any count under 5 to stop re-identification.

### 3.5 Coupons and leads

- **Coupons:** the brand gives either one shared code or a pool of unique codes. The card shows the code after a tap ("Reveal code") and logs `code_revealed`. **Redemption** is only knowable from the brand's side: shared code → the brand reports total uses; unique codes → the brand sends back used codes and Drapr matches them (this ties a sale to a closet, so mention it in the notice). Simplest v1: one shared code plus the affiliate/UTM link.
- **Leads:** only when the user taps "Send my details to X", on a sheet that shows exactly what goes (name, phone or email, size, the piece) and to whom, unticked by default. Store a consent record (who, which brand, what fields, when, notice version). Send by email/webhook to the brand; Drapr keeps the lead 30 days for disputes, then deletes it. Withdrawal goes on the brand's side too, so the brand contract must say it deletes on request. **Not in v1.**

### 3.6 Data (when the slot is built)

```sql
create table public.brands (id uuid primary key default gen_random_uuid(), name text not null, contact_email text, active bool not null default true, created_at timestamptz not null default now());
create table public.brand_pieces (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  title text not null, link text not null, image_key text not null,
  price_paise int, kind text, tradition text, colour text, gender text,
  coupon_code text, active bool not null default true
);
create table public.ad_events (
  id bigint generated always as identity primary key,
  brand_piece_id uuid not null references public.brand_pieces(id) on delete cascade,
  closet_id uuid references public.closets(id) on delete set null,  -- frequency caps only; never leaves Drapr
  kind text not null check (kind in ('impression','tap','drape','shop_click','code_revealed')),
  created_at timestamptz not null default now()
);
```

Purge `ad_events.closet_id` to null after 30 days (the daily retention purge already exists). Include ad events in the data export and delete them with the account (`account-data.server.ts`). After DDL: `neon data-api refresh-schema` (MISTAKES.md).

## 4. How it fits pricing and the other plans

- **Pricing plan (prepaid packs, Free as the hook):** ads fit as a second income on Free, not a replacement. A **sponsored drape doesn't count** against the daily cap; the brand pays for it. This doesn't make the shrinking pool worse (pricing plan §3). Sponsored drapes should run on klein under Workers Paid, never on the shared free pool.
- **Can ads pay for free drapes?** Yes on paper: one affiliate sale (₹55 to ₹110) ≈ 450 to 900 drapes; ₹10k/month from one pilot brand ≈ 83,000 drapes, way past what Free costs at today's scale (pricing plan: 1,000 active users ≈ ₹7,400/month). In practice affiliate cash arrives 3 to 5 months late, so it can fund the "guaranteed 5 a day" only once a direct brand deal exists.
- **Pack buyers:** should paying users see sponsored cards? Shop links stay (they're useful), but the sponsored slot could switch off with any active pack. Question for Vamshi (Q4).
- **Stylist plan:** the slot depends on `tradition`/`kind` and `checkPair()`. Sponsored cards use the stylist's chosen *kind*, never its text.
- **Redesign (`redesign/lively`):** the "Sponsored" card is a new component. Build it after the redesign lands, in its tokens.

## 5. Smallest first version

**Step 0: affiliate shop links (about a day, after a Cuelinks account exists).**
1. Vamshi signs up with Cuelinks and gets approved for Myntra (and Amazon Associates directly). Read the network's own app/native-ads terms first (Q2).
2. `shopUrl()` builds a Myntra search deeplink for India (Myntra search pages are plain URLs like `myntra.com/olive-kurta`; **check the format live**), wrapped in the Cuelinks link with a random sub-ID. Keep Google Shopping as the fallback.
3. "Shop similar" on try-on results: the same link for each piece's `kind` + colour.
4. One line near each group: "Drapr may earn a commission from shop links." Privacy page: add the purpose and Cuelinks/Amazon as recipients of a click (they set their own cookies once the user leaves Drapr).
5. Umami event `shop_click` with the store name. Nothing else stored.

**Step 1: one sponsored, drapeable slot (2 to 3 days, after the stylist plan's step 1).**
1. One hand-picked D2C ethnic-wear brand, 20 to 50 flat-lay pieces from a CSV.
2. The three tables above.
3. In `studio-feed.ts`: after organic pairs, one card "Sponsored · {Brand}" if a brand piece passes `checkPair()` with a wardrobe piece on screen; contextual only, max one per screen, at most 3 times a day per closet.
4. "Try it on" drapes it on the default body shot, outside the daily cap.
5. Privacy page section "Sponsored pieces" + terms line. Weekly counts by CSV.

**Measure for 4 weeks:** shop-click rate, sponsored tap and drape rate, whether daily drapes or saves drop for people who see the slot (the trust check), and feedback mentions of "ads".

**Not in v1:** self-serve sign-up, brand logins, CPC/CPM billing, leads, unique coupons, profile targeting, anything in chat.

## Sources (read 2026-12-05)

- Code: `src/routes/privacy.tsx`, `src/lib/colour-shades.ts`, `src/components/atelier/style-notes.tsx`, `src/lib/brand.ts`, `src/lib/import-garment.server.ts`, `src/lib/share.server.ts`; plans `docs/notes/pricing-plan.md`, `docs/notes/stylist-accessories-pose-plan.md`.
- Live: cuelinks.com/campaigns/myntra and /ajio, affiliate-program.amazon.in/welcome/compensation (Nov 2026 table), earnkaro.com Myntra article (dated Nov 2026), ascionline.in/social/faqs.
- Secondary only: DPDP Rules timeline (dpdpactindia.com, auditdpdp.com, Mondaq), CCPA dark-patterns summaries (Mondaq, Deloitte). PIB rules PDF and consumeraffairs.nic.in did not load.

## Open questions for Vamshi

1. **Ads at all, or affiliate links only for now?** I recommend Step 0 now, the sponsored slot after the stylist rules land.
2. **Cuelinks account:** will you sign up (needs your details and site review), and ask them whether an in-app "native" card is allowed for Ajio?
3. **Targeting:** contextual only (my pick), or also a "Personalise brand picks" opt-in later? The opt-in needs an 18+ check and a privacy rewrite.
4. **Pack buyers:** hide the sponsored slot for anyone with an active pack?
5. **Imported links:** may Drapr turn a user's own Myntra link into an affiliate link (disclosed, on click)?
6. **First brand:** do you have a D2C ethnic-wear brand in mind for a flat-fee pilot? What fee feels right (I guessed ₹5k to ₹20k a month)?
7. **Leads:** worth it at all for Drapr, or leave them out until a brand asks?
8. **Legal check:** happy to get one lawyer/CA pass on the disclosure lines, the privacy rewrite and the under-13 vs under-18 age line before Step 1?
