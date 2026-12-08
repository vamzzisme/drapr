# Drapr pricing plan

_Written 2026-12-05. Plan only: nothing here is built, no billing provider is set up. Prices were read from live pages on 2026-12-05. **Unverified** means it was not confirmed on a page or in the code. Rupee figures use **₹88 = $1** (an assumption, not a live rate)._

## The short version

- **Drapes are almost free to run.** One drape on flux-2-klein-4b costs about **₹0.12** ($0.0014). Even someone who drapes 15 a day for a month costs about ₹55. A payment fee on a ₹99 sale (₹2.34 on Razorpay) is bigger than what most users' drapes cost.
- **So per-drape billing for everything is the wrong unit.** The costly things are the planned ones: Studio-quality drapes on Gemini image (₹3 to ₹6 each), poses on paid engines (₹2 to ₹20), video clips (₹6.60 to ₹20 each, live video ₹1.76 a second). Those are worth charging for. Plain drapes are worth giving away.
- **Recommendation:** keep Free as it is, then sell **prepaid packs per feature, paid once by UPI, valid 30 days, no autopay**. It's "pay only for what you use" in the form Indians already know from mobile recharges. Start with one pack type, and a fake-door test before any billing code.
- **One thing to fix first, whatever the model:** the "15 a day" is a ceiling that shrinks as more people use Drapr. With 22 or more closets draping in a week, everyone gets 3 (see §3).

## 1. What each feature costs Drapr

Sources: `src/lib/render-cap.server.ts`, `src/lib/tryon/providers.server.ts`, `src/lib/ai-chat.server.ts`, `src/lib/tagging.server.ts`, `src/lib/image-compress.ts`, `docs/notes/stylist-accessories-pose-plan.md`, and the price pages in §7.

| Feature | Runs on (today, from code) | Cost per use | Per month for a heavy user |
|---|---|---|---|
| Drape, up to 3 pieces | Workers AI `@cf/black-forest-labs/flux-2-klein-4b`, 768x1024 out = 4 output tiles × $0.000287 + up to 4 input tiles × $0.000059 | **$0.0014 ≈ ₹0.12** (code says 130 neurons, measured) | 15/day × 30 = ₹55 |
| Drape, 4+ pieces | klein does 3 pieces a pass (`KLEIN_PIECES_PER_PASS`), so a second pass | about ₹0.25 | |
| Drape on Hugging Face Spaces | Free public Spaces. Single-garment drapes try `hf_spaces` **before** klein (`free` order in `buildChain`); multi-piece outfits try klein first | **₹0** to Drapr (uses the user's own ZeroGPU quota; Spaces go down) | ₹0 |
| Accessory edit pass | In-browser Qwen-Image-Edit Space (`edit-pass.ts`) | ₹0 | ₹0 |
| Auto-tagging | `chatJson` "fast" tier: user's key, then `GEMINI_API_KEY` (Gemini Flash-Lite first), then Workers AI Mistral/Llama | Paid Flash-Lite 3.5 ($0.30 in / $2.50 out per M): about **$0.001 ≈ ₹0.09** a photo (**estimate**: ~1.5k in, ~300 out). **₹0 if `GEMINI_API_KEY` is a free-tier key (unverified which it is)** | 50 pieces ≈ ₹4.50, once |
| Stylist chat turn | "smart" tier: Gemini Flash models (3.5, 3.6, …) | **Estimate** for ~4k in + 500 out on Flash 3.8: $0.005 (₹0.44) now; **$0.01 (₹0.88) from 1 Jan 2027**, when Google doubles Flash to $1.50 / $7.50. On Flash-Lite 3.5: $0.0025 (₹0.22) | 10 turns/day: ₹66 to ₹264. **The most expensive free thing today if the key is paid** |
| Stylist on the Workers AI fallback | Mistral Small 3.1, $0.351 / $0.555 per M | about $0.0017, but **~155 neurons, more than a drape**, out of the same free pool (15% reserve = ~10 turns a day across everyone) | |
| Storage | R2: $0.015/GB-month, 10 GB free, free egress, Class B reads 10M/month free | Photos are WebP, max 1400 px (`image-compress.ts`). **Estimate** ~40 MB per active user (50 pieces + 200 drapes) = $0.0006/month | 10 GB free ≈ 250 users; 1,000 users ≈ $0.45/month |
| **Planned:** stylist knowledge base | Same chat, +1 to 2k tokens a call | +$0.0003 to $0.001 a call | negligible |
| **Planned:** accessory detail shot | klein on a face/wrist photo, 1 out + 2 in tiles | $0.0004 ≈ ₹0.035 | negligible |
| **Planned:** back view from own back photo | a normal klein drape | ₹0.12 | as drapes |
| **Planned:** generated pose | klein (quality unproven) ₹0.12; Qwen Edit 2511 on fal ~$0.024 (₹2.10); Gemini image $0.034–0.067 (₹3–6, **summary-read**); FASHN Edit $0.075–0.225 (₹6.60–20) | 17 to 160× a drape | |
| **Planned:** wardrobe from one laid-out photo | Gemini Flash `chatJson` | ~$0.001 (**estimate**) | |
| **Planned:** Studio drape (better engine) | Gemini `gemini-3.1-flash-lite-image` $0.0336 or `gemini-3.1-flash-image` $0.067 per 1K image (**summary-read**, no free tier); needs `GEMINI_IMAGE_API_KEY`, not set in production | **₹3 to ₹6** | |
| **Planned:** 5 s clip of a finished drape | FASHN image-to-video: 480p 1 credit $0.075 (₹6.60), 720p $0.225 (₹20) | ₹6.60 to ₹20 a clip | |
| **Planned:** live mirror | Decart Lucy VTON realtime, $0.02 a second | **₹1.76 a second**, ₹53 for 30 s, ₹106 a minute (≈ 850 drapes) | |

Fixed costs that come with paying users: **Workers Paid, $5/month minimum** (needed to go past 10,000 neurons a day at all: "To use more than 10,000 Neurons per day, you need to sign up for the Workers Paid plan"). Whether Drapr's Cloudflare account is on Workers Paid today is **unverified**. On Workers Free, a drape after the pool runs out gets a 429 and the chain moves on to `hf_spaces`.

**What this means for pricing:** three cost tiers.
1. **Pennies** (drapes, tagging, detail shots, back view, storage): give away, cap only to stop abuse.
2. **Rupees** (Studio drapes, generated poses, stylist on Flash after Jan 2027): sell in packs.
3. **Tens of rupees** (video clips, live mirror): sell only prepaid, never from a free allowance.

## 2. Three pricing shapes

Vamshi's idea is "pay only for what you use": pick the features and the drape cap you want, pay exactly for that, and see only what you picked. Here are three ways to do it.

### A. Pure à-la-carte modules (build your own plan, billed monthly)

Example: Drapes at 30 a day ₹19, Stylist ₹29, Studio drapes ₹49, Video ₹99. Tick what you want and the total is your monthly bill.

| For | Against |
|---|---|
| Closest to the idea. Feels fair, nothing wasted. | **Choice overload at sign-up.** A new user doesn't yet know whether they want the stylist or video. Each tick is a decision, and every decision is a place to quit. |
| Easy to say "₹19 if all you want is drapes". | **Confusing bill.** ₹19 + ₹29 + ₹49 = ₹97 plus a GST line, changing whenever someone adds a module mid-month (proration). Small monthly bills that change are the ones that get disputed. |
| Each module's price can follow its cost. | **UPI Autopay doesn't like changing amounts.** A mandate is set up for a maximum amount. RBI rules (from memory, **unverified on a page**) need a pre-debit notice before each charge and extra authentication above ₹15,000. Razorpay lists UPI subscription pricing as "on request"; Cashfree lists **₹7.50 + ₹5 per mandate and per debit** under ₹1,000 (how the two parts combine is unclear on the page). Even ₹5 alone is 26% of a ₹19 module. |
| | **The module cost is mostly fee.** The drapes module's real cost is ₹2 to ₹55 a month. Most of a ₹19 price would be payment fees and GST. |
| | **Hiding unpicked features kills discovery.** Users never see that video exists, so they never buy it. |
| | Most to build: per-feature flags, proration, recurring mandates, failed-debit handling, cancellation. |

### B. Free base plus add-on packs (a few fixed monthly packs)

Example: Free; then **Studio** ₹99/month, **Motion** ₹149/month, **Stylist+** ₹49/month. Turn a pack on or off.

| For | Against |
|---|---|
| Keeps the modular feel with 3 or 4 choices instead of 8. | Still a monthly subscription per pack, with the same autopay friction. Many Indian users won't set up a mandate for a ₹49 app. |
| Round prices, a readable bill. | "Pay for what you use" is weaker: someone who makes 2 clips in a month pays for the whole Motion month. |
| Easy to explain on the pricing page. | Packs need usage limits inside them anyway (video can't be unlimited at ₹6.60 a clip), so it becomes credits again in disguise. |

### C. Prepaid packs per feature (recharge, pay once, use within 30 days)

Example: **Drapes** "pick your cap" 100 for ₹29, 300 for ₹79, 1,000 for ₹199; **Studio drapes** 30 for ₹149; **Clips** 10 for ₹149. Each paid once by UPI and valid 30 days.

| For | Against |
|---|---|
| **Truly pay for what you use**, and the user picks the cap, which was the idea. | Clashes with the marketing line "others sell credits, we give 15 a day". Fix: never call them credits, and keep Free exactly as it is (packs stack **on top** of free). Each pack counts in its own unit (drapes, clips), never one shared "credit" currency. |
| **Fits how Indians pay:** one UPI tap, like a mobile recharge. No mandate, no autopay, no surprise debit, no cancel flow. | Revenue isn't recurring. A user has to come back and buy again. |
| The bill is one line: "300 drapes, ₹79". | Expiry rules (30 days) need saying plainly, or they feel like a trap. |
| Every pack's price can sit well above its worst-case cost (below). | Prepaid balances have accounting rules: GST is due at sale, and a closed wallet used only for Drapr's own services is, as far as I know, outside RBI's prepaid-instrument licensing (**unverified, ask a CA**). Using packs, not a rupee wallet, keeps this simple. |
| Least to build (§5). | |

**Worst-case margin on the example packs** (every unit used, drapes at ₹0.15 to allow for some second passes, Razorpay 2% + 18% GST on the fee):

| Pack | Price | Max cost to run | Fee | Left over at 100% use |
|---|---|---|---|---|
| 100 drapes | ₹29 | ₹15 | ₹0.68 | ₹13 |
| 300 drapes | ₹79 | ₹45 | ₹1.86 | ₹32 |
| 1,000 drapes | ₹199 | ₹150 | ₹4.70 | ₹44 |
| 30 Studio drapes (flash-lite image) | ₹149 | ₹89 | ₹3.52 | ₹56 |
| 10 clips (480p, 5 s) | ₹149 | ₹66 | ₹3.52 | ₹79 |

Real use is usually well under 100%, so real margins are higher. GST on the sale itself is left out; whether it applies depends on registration (open question).

## 3. The free tier

What the code does today (`dailyCap` in `src/lib/render-cap.server.ts`):

- Pool: 10,000 free neurons a day, 15% kept back for tagging and the stylist, 130 neurons a drape → **65 drapes a day across everyone**.
- Each account gets `65 / closets that draped in the last 7 days`, clamped between **3 and 15**. Admins have no cap. Resets at 00:00 UTC = 5:30 am IST.
- So it's **15 only while 4 or fewer closets drape in a week.** 5 closets → 13 each; 10 → 6; 22 or more → 3.
- The floor of 3 can use more than the pool. On Workers Free those drapes get a 429 and fall to the free Spaces.
- The guest drape on the home page is outside this count (**unverified**: not traced).

**The claim "we give 15 a day" isn't true once Drapr has traction.** Choices:
1. Say "**up to** 15 free drapes a day". Honest today, costs nothing.
2. Move to Workers Paid ($5/month) and pay the overage so the number holds. If everyone used all 15: ₹55 per user a month. If an active user averages 2 drapes a day: ₹7.40 per user a month, so 1,000 such users ≈ ₹7,400 ($84) a month. Affordable as marketing only with some revenue behind it.
3. Mixed (recommended): Workers Paid, a **guaranteed 5 a day**, "up to 15" when the pool allows. Cost per user is capped at ₹18 a month.

Keep the guest drape and Free as the hook. Packs are for people who already love it.

## 4. Competitors

Read 2026-12-05. Rupees at ₹88/$.

| Product | Who it's for | Price | Per image | Free |
|---|---|---|---|---|
| **FASHN** (app) | Brands, sellers | Basic $19/month (₹1,672) for 200 credits; Pro $49 (₹4,312) for 750 + 50 a day; Agency $99. Yearly is ~2 months free. Top-ups $0.075 a credit. | ~$0.065 to $0.095 a credit (₹5.70 to ₹8.40); "most tools start at 1 credit per image" | 10 credits once, no card |
| **FASHN** (API) | Developers | $0.075 a credit, $7.50 minimum | $0.075 | none |
| **Botika** | Brands (on-model photos) | Billed yearly: Personal $20/month, Pro $48, Max $80. A 2K on-model photo is 30 credits. | ~$0.60 to $0.71 a photo (₹53 to ₹62) | 24-hour trial with 1,000 credits |
| **FitRoom** | Consumers | Free: 10 credits a month, 10 wardrobe items, watermark. Standard and Pro prices **didn't render** on the page ("$0", "Save NaN%"): re-check in a browser. | not on page | 10 credits a month |
| **Kolors try-on site** (kolors-virtual-try-on.com, run by QMIAI LTD, not Kling's own) | Consumers | $9.90 (₹871) for 500 credits; $19.90 for 1,500; $39.90 for 4,000 | ~$0.01 to $0.02 a credit; credits per image not on page | not stated |
| **Drapr today** | Consumers in India | ₹0 | ₹0 | up to 15 a day (~450 a month at best), own Gemini/OpenAI key, 1 guest drape |

What this says:
- FASHN and Botika sell to businesses at ₹1,500 to ₹7,000 a month. They aren't Drapr's price reference; the consumer ones are.
- Consumer try-on apps give 10 a **month** free. Drapr's up-to-15 a **day** really is a strong line, even at the floor of 3.
- The cheapest consumer paid plan found is ~₹870 a month, priced for US users. Drapr can undercut by 10×: ₹29 to ₹199 packs still clear cost.

## 5. What building it takes

### Billing provider (fees read 2026-12-05)

| Provider | INR UPI | Indian card | International card | Merchant of record | Fit |
|---|---|---|---|---|---|
| **Razorpay** | "Zero MDR, 2% platform fee applies" (page contradicts itself; read it as 2%). UPI QR 0.99%. | 2% | up to 3% | no | **Best fit.** No setup fee or AMC. 18% GST on the fee → 2.36% all-in. Subscriptions on cards 0.9% extra; UPI subscriptions "on request". Payment Links and Checkout do one-time UPI with no code beyond a webhook. |
| **Cashfree** | "as per the applicable law" (not stated) | 1.95% | 2.99% | no | Fine alternative. Zero fee on the first ₹20L under a festive offer till 31 Mar 2027. UPI Autopay ₹7.50 + ₹5 per mandate and debit under ₹1,000, too much for small subscriptions. Parts read via a summary. |
| **Stripe India** | not on page | 2% (domestic debit 0.4% capped ₹200) | 3%, +2% for conversion | no | Pricing page leads with "Request an invite". UPI not mentioned. Not for v1. |
| **Dodo Payments** | 4% + 15¢ (+0.5% for subscriptions) | same | +1.5% outside the US | yes | Handles global tax. The 15¢ (₹13) is 13% of a ₹99 sale. Only if Drapr sells abroad a lot. |
| **Paddle** | no INR/UPI on page | 5% + 50¢ | same | yes | 50¢ = ₹44, half of a ₹99 sale. No. |
| **Lemon Squeezy** | no INR/UPI | 5% + 50¢ | same | yes | "No longer accepting new sign-ups and will shut down on March 31, 2027." No. |

**Pick Razorpay** for v1. Fixed per-payment fees (Dodo, Paddle) ruin small INR prices; Razorpay's are percentage only.

Razorpay needs KYC: business PAN, bank account, and website pages for pricing, terms, refunds and contact. Whether Vamshi can onboard as an individual or sole proprietor without GST registration is **unverified**.

### Data in Neon

One table covers both feature flags and packs:

```sql
create table public.closet_packs (
  id uuid primary key default gen_random_uuid(),
  closet_id uuid not null references public.closets(id) on delete cascade,
  feature text not null check (feature in ('drapes','studio','clips')),
  quantity int not null check (quantity > 0),
  used int not null default 0 check (used <= quantity),
  expires_at timestamptz not null,
  razorpay_payment_id text unique not null,  -- the webhook is retried; this makes it idempotent
  amount_paise int not null,
  created_at timestamptz not null default now()
);
```

- **Has the feature** = a row for that feature with `used < quantity and expires_at > now()`. No separate flags table.
- **Metering** = one atomic statement when a paid unit is spent: `update closet_packs set used = used + 1 where id = (select id … order by expires_at limit 1 for update skip locked) and used < quantity returning id`. No row returned means no balance. Spend the free daily allowance first, then the pack.
- **Caps** stay in `assertUnderDailyCap`: if the free cap is used up, try to spend a pack unit before throwing.
- Paid drapes should go to klein first, not to `hf_spaces` (a paying user shouldn't wait on a cold Space).
- After the DDL: `neon data-api refresh-schema` on each branch (see MISTAKES.md).

### Showing and hiding features

Vamshi's idea is to hide features a user didn't pick. **I'd not hide by default:** a hidden feature can't be discovered or bought. Instead:
- show paid features with a small "pack" tag and the price; tapping opens the pack;
- add one setting, "Hide features I don't use", for people who want a clean screen.
The client already loads account data (`accountQuery`); add the active packs to it and filter the nav from that.

### Smallest first version

**Step 0, a fake door (half a day, no billing).** Add the packs to `src/routes/pricing.tsx` (it already says "Pro coming soon, TBA") and a "Get more" button on the cap message ("That's your N free try-ons for today"). The button says "Packs are coming. Want one?" and logs an Umami event per pack. Run two weeks. If almost nobody taps, no billing code gets written.

**Step 1, one pack, one provider (2 to 3 days, estimate).**
- Workers Paid on the Cloudflare account, so paid drapes can't hit the 429.
- Razorpay Checkout for a single pack type: **Drapes, pick your cap** (100 / 300 / 1,000 at ₹29 / ₹79 / ₹199, valid 30 days).
- Webhook `payment.captured` → verify the signature → insert into `closet_packs`.
- `assertUnderDailyCap` spends a pack unit after the free cap.
- "N drapes left, until 4 Jan" on the account page and on the cap message.
- Terms and refund page update; privacy page names Razorpay.

Leave out of v1: subscriptions, autopay, proration, feature hiding, Studio and clip packs (until their engines exist), international pricing, invoices beyond Razorpay's receipt.

**Step 2:** the Studio pack, once `GEMINI_IMAGE_API_KEY` is funded (roadmap 7). **Step 3:** the clip pack, after the bake-off in the stylist plan.

## 6. Recommendation

**Model C, prepaid feature packs, on top of the free tier you already have.**

- **Free:** "up to 15 drapes a day" (guaranteed 5 once on Workers Paid), tagging, stylist chat with a daily limit, guest drape. This is the hook and the marketing line.
- **Drapes pack:** pick your cap, 100 / 300 / 1,000 for ₹29 / ₹79 / ₹199, 30 days. Never shrinks with the pool, klein first, no Space queue.
- **Studio pack** (later): 30 Studio drapes for ₹149.
- **Clips pack** (later): 10 five-second clips for ₹149.
- **Live mirror** (much later): by the minute, prepaid only, e.g. 5 minutes for ₹799 (cost ₹528 at $0.02 a second). Price it after measuring.
- **Own key:** stays free and unlimited. It costs Drapr nothing.

Why this one: it is "pay only for what you use", the user picks the cap, the bill is one line, UPI is one tap, and there's no mandate to cancel. The modules show up as packs you add when you need them, not a form to fill in at sign-up.

## 7. Sources (read 2026-12-05)

- Cloudflare Workers AI pricing, developers.cloudflare.com/workers-ai/platform/pricing (page dated 2026-11-18): 10,000 neurons a day free, $0.011 per 1,000 after, Workers Paid needed past the free allowance; flux-2-klein-4b, Mistral Small 3.1, Llama 4 Scout prices.
- Cloudflare Workers pricing (dated 2026-12-03): $5/month minimum.
- Cloudflare R2 pricing (dated 2026-10-30).
- Gemini API pricing, now at aistudio.google.com/docs/pricing: Flash 3.8 / 3.6 and Flash-Lite 3.5 read verbatim; free tier "used to improve our products: Yes". Image model prices **summary-read**.
- fashn.ai/pricing, botika.com/pricing, fitroom.app/pricing (prices didn't render), kolors-virtual-try-on.com/pricing.
- razorpay.com/pricing (says "Last updated: May 2026"), stripe.com/in/pricing (partly summary), lemonsqueezy.com/pricing, paddle.com/pricing, dodopayments.com/pricing, cashfree.com/payment-gateway-charges (partly summary).
- FASHN video, Decart, fal prices: from `docs/notes/stylist-accessories-pose-plan.md`, read the same day by another session; not re-read here.

## Open questions for Vamshi

1. **Packs or subscriptions?** I recommend one-time packs. A subscription brings back recurring revenue but needs autopay.
2. **Hide or show-locked?** Hide unpicked features (your idea), or show them with a price tag plus a "hide what I don't use" switch (my suggestion)?
3. **The "15 a day" line:** change it to "up to 15", or pay for Workers Paid and guarantee a floor (5?) so the line stays mostly true?
4. **Is the Cloudflare account on Workers Paid?** And is `GEMINI_API_KEY` a free-tier key? If so, Google may use users' wardrobe photos and chats to improve its products, which the privacy page should say, and paying users shouldn't be on it.
5. **Business setup for Razorpay:** individual, sole proprietor or company? GST registered? (Decides KYC and whether prices carry GST.)
6. **Which paid feature first, after plain drape packs:** Studio quality or video clips?
7. **Fake door first?** Two weeks of "Want a pack?" taps before writing billing code.
8. **International users:** ignore for v1 (Razorpay takes international cards at ~3%), or plan a USD price?
