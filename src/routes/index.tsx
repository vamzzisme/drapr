import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import heroModelA from "@/assets/hero-model-a.jpg";
import { BeforeAfter } from "@/components/atelier/before-after";

/**
 * A real body shot and the try-on Drapr made from it, for the hero slider.
 * ponytail: unset until a genuine pair is available (never a mock-up); the
 * editorial photo shows meanwhile. Import both images and set them here.
 */
const HERO_PAIR: { before: string; after: string } | null = null;
import { InstantTryOn } from "@/components/atelier/instant-tryon";
import { ParallaxMedia } from "@/components/atelier/parallax-media";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { accountQuery } from "@/lib/queries";
import { pageSeo, siteOrigin } from "@/lib/seo";

const INSTALL_STEPS = [
  {
    platform: "iPhone / iPad",
    steps: [
      "Open drapr in Safari.",
      "Tap the Share button in the bottom bar.",
      "Scroll down and tap “Add to Home Screen”.",
      "Tap Add. Drapr now opens full screen, like an app.",
    ],
  },
  {
    platform: "Android",
    steps: [
      "Open drapr in Chrome.",
      "Tap the ⋮ menu, top right.",
      "Tap “Install app” or “Add to Home screen”.",
      "Confirm. The D. icon lands on your home screen.",
    ],
  },
];

const HOW_IT_WORKS = [
  {
    title: "Photograph your closet",
    body: "Shoot or import every piece you own. Drapr tags colour, category and fabric for you.",
  },
  {
    title: "Drape it on your body",
    body: "Pick a piece, pick your body shot. The drape redraws the garment on you, fall and shadow included.",
  },
  {
    title: "Compose and keep looks",
    body: "Pair tops and bottoms, save the fits that work, and share a look with a single link.",
  },
];

const FAQS = [
  {
    q: "What exactly does the free drape do?",
    a: "You give it a photo of yourself and a photo of a garment. The model redraws your photo with that piece actually draped on your body, including fabric fall, shadows and fit. It is not a sticker pasted on top.",
  },
  {
    q: "Do I need an account?",
    a: "Not for the first drape. Sign in when you want to keep results, catalogue what you own, compose looks and get styling reads on your colouring.",
  },
  {
    q: "What photo works best?",
    a: "Stand front on, full body, plain background, even light, arms slightly away from your sides. For the garment, a flat lay or clean product shot beats a crowded photo.",
  },
  {
    q: "Where do my photos go?",
    a: "They are sent to the try-on engine and returned to your screen. The free demo keeps nothing on your device beyond the current page, and signed-in wardrobes are locked to your account only.",
  },
  {
    q: "Does it cost anything?",
    a: "No. Drapr runs on free tiers. If you push heavy volume you can plug in your own AI key from Settings.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes, and you can install it to your home screen so it opens full screen without the browser bars. Steps are just above.",
  },
];

export const Route = createFileRoute("/")({
  head: () => {
    const seo = pageSeo("/");
    return {
      meta: [
        { title: "Drapr · AI Virtual Try-On & Digital Wardrobe" },
        {
          name: "description",
          content:
            "Catalogue every piece you own, compose looks, and see clothes on your own photo with free AI try-on. No account required.",
        },
        { property: "og:title", content: "Drapr · AI Virtual Try-On & Digital Wardrobe" },
        {
          property: "og:description",
          content: "A digital wardrobe and AI fitting room for everything you own.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...seo.meta,
      ],
      links: seo.links,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "Drapr",
            url: siteOrigin(),
            applicationCategory: "LifestyleApplication",
            operatingSystem: "Web",
            description:
              "A digital wardrobe and AI fitting room: catalogue your clothes, build looks and try garments on your own photo.",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          }),
        },
      ],
    };
  },
  component: HomePage,
});

function HomePage() {
  const { data: account } = useQuery(accountQuery);
  const signedIn = Boolean(account?.signedIn);

  return (
    <div>
      <section className="border-b border-border">
        <div className="mx-auto grid w-full max-w-[1600px] items-center gap-8 px-4 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-10">
          <div>
            <h1 className="display reveal pb-[0.22em] text-display-xl">
              Wear it
              <br />
              <span className="italic">before</span> you
              <br />
              buy it<span className="text-accent">.</span>
            </h1>

            <p className="rise copy-lg mt-8 max-w-lg text-muted-foreground">
              Photograph what you own, compose looks from it, then drape any piece over your own
              body shot. Free, in your browser.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
              {signedIn ? (
                <>
                  <Link
                    to="/studio"
                    className="micro group inline-flex items-center justify-center gap-2 bg-foreground px-7 py-4 text-background ink-fill ink-fill-invert"
                  >
                    Open the studio
                    <ArrowUpRight className="arrow-nudge h-4 w-4" />
                  </Link>
                  <Link
                    to="/try-on"
                    className="micro inline-flex items-center justify-center gap-2 border border-foreground px-7 py-4 ink-fill"
                  >
                    Try on
                  </Link>
                </>
              ) : (
                <>
                  <a
                    href="#instant-try-on"
                    onClick={(event) => {
                      event.preventDefault();
                      document
                        .getElementById("instant-try-on")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="micro group inline-flex items-center justify-center gap-2 bg-foreground px-7 py-4 text-background ink-fill ink-fill-invert"
                  >
                    Try one free render
                    <ArrowUpRight className="arrow-nudge h-4 w-4" />
                  </a>
                  <Link
                    to="/auth"
                    className="micro inline-flex items-center justify-center gap-2 border border-foreground px-7 py-4 ink-fill"
                  >
                    Build my wardrobe
                  </Link>
                </>
              )}
            </div>
          </div>

          <figure className="relative aspect-[3/4] w-full bg-secondary">
            {HERO_PAIR ? (
              <div className="absolute inset-0">
                <BeforeAfter
                  before={HERO_PAIR.before}
                  after={HERO_PAIR.after}
                  beforeAlt="A full-body photo before the try-on"
                  afterAlt="The same photo with a garment draped on by Drapr"
                />
              </div>
            ) : (
              <>
                <ParallaxMedia className="absolute inset-0">
                  <img
                    src={heroModelA}
                    alt="Editorial portrait of a model in an oversized draped wool coat"
                    width={768}
                    height={1024}
                    className="h-full w-full object-cover grayscale"
                  />
                </ParallaxMedia>
                <span aria-hidden className="pointer-events-none absolute inset-0 hero-grain" />
              </>
            )}
          </figure>
        </div>
      </section>

      <section className="grid grid-cols-1 border-b border-border sm:grid-cols-3">
        {HOW_IT_WORKS.map((item, index) => (
          <div
            key={item.title}
            className="border-b border-border px-4 py-8 last:border-b-0 sm:border-b-0 sm:border-r sm:px-8 sm:py-10 last:sm:border-r-0"
          >
            <p className="micro text-muted-foreground">{String(index + 1).padStart(2, "0")}</p>
            <h2 className="display mt-3 text-display-sm">{item.title}</h2>
            <p className="copy mt-3 text-muted-foreground">{item.body}</p>
          </div>
        ))}
      </section>

      <section
        id="instant-try-on"
        className="mx-auto w-full max-w-[1600px] scroll-mt-24 px-4 py-12 sm:px-8 sm:py-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <h2 className="display text-display-sm">One free drape. No account.</h2>
          <p className="micro text-muted-foreground">Two photos in, one fit out</p>
        </div>
        <div className="mt-8">
          <InstantTryOn />
        </div>
      </section>

      <section id="extension" className="border-y border-border bg-secondary">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col items-start justify-between gap-6 px-4 py-12 sm:flex-row sm:items-center sm:px-8 sm:py-16">
          <div>
            <p className="micro text-muted-foreground">Chrome · Edge · Brave · Arc · Opera</p>
            <h2 className="display mt-3 text-display-sm">Drape while you shop</h2>
          </div>
          <Link
            to="/extension"
            className="micro group inline-flex items-center justify-center gap-2 bg-foreground px-7 py-4 text-background ink-fill ink-fill-invert"
          >
            Install the extension
            <ArrowUpRight className="arrow-nudge h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
          <h2 className="display text-display-sm">Keep it in your pocket</h2>
          <p className="copy mt-3 max-w-xl text-muted-foreground">
            Drapr installs straight to your home screen. No store, no download queue.
          </p>
          <div className="mt-8 grid gap-px bg-border sm:grid-cols-2">
            {INSTALL_STEPS.map((guide) => (
              <div key={guide.platform} className="bg-background p-6 sm:p-8">
                <p className="micro text-muted-foreground">{guide.platform}</p>
                <ol className="mt-4 space-y-3">
                  {guide.steps.map((step, index) => (
                    <li key={step} className="copy grid grid-cols-[1.75rem_1fr] items-baseline gap-4">
                      <span className="micro text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
        <h2 className="display mt-4 text-display-md leading-[0.95] tracking-tight">FAQ</h2>
        <Accordion type="single" collapsible className="mt-2">
          {FAQS.map((faq) => (
            <AccordionItem key={faq.q} value={faq.q} className="border-border">
              <AccordionTrigger className="copy-lg text-left hover:no-underline">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="copy max-w-3xl text-muted-foreground">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
