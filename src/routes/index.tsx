import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import heroAfter from "@/assets/hero-after.jpg";
import heroBefore from "@/assets/hero-before.jpg";
import { BeforeAfter } from "@/components/atelier/before-after";
import { InstantTryOn } from "@/components/atelier/instant-tryon";
import { cardMedia, primaryPill, softCard, softPanel } from "@/components/atelier/page-top";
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
    a: "You add a photo of yourself and a photo of a piece. Drapr redraws your photo with you wearing it, folds, shadows and fit included. It's not a sticker on top.",
  },
  {
    q: "Do I need an account?",
    a: "Not for your first one. Sign in when you want to keep your results, save what you own and build looks.",
  },
  {
    q: "What photo works best?",
    a: "A full-length photo, facing the camera, in good light, arms a little away from your body. For the piece, a clean product photo works best.",
  },
  {
    q: "Where do my photos go?",
    a: "They go to the try-on engine and straight back to you. Keeping your real face on the result happens in your browser. The free try-on keeps nothing, and once you sign in, your wardrobe is only visible to you.",
  },
  {
    q: "Does it cost anything?",
    a: "It's free, with about 8 try-ons a day per account so there's enough for everyone; the count resets at 5:30 am. A Pro plan with the extras comes later, and we'll say so before anything costs money. You can also use your own Gemini or OpenAI key in Settings.",
  },
  {
    q: "How many photos of myself can I keep?",
    a: "Two body shots. Delete one to add another. A clear, full-length photo facing the camera works best.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. Add it to your home screen and it opens like an app. The steps are just above.",
  },
];

export const Route = createFileRoute("/")({
  head: () => {
    const seo = pageSeo("/");
    return {
      meta: [
        { title: "Drapr · AI virtual try-on and digital wardrobe" },
        {
          name: "description",
          content:
            "Catalogue every piece you own, compose looks, and see clothes on your own photo with free AI try-on. No account required.",
        },
        { property: "og:title", content: "Drapr · AI virtual try-on and digital wardrobe" },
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
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQS.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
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
      <section>
        <div className="mx-auto grid w-full max-w-[1600px] items-center gap-8 px-4 pb-10 pt-8 sm:px-8 sm:pb-16 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-10">
          <div>
            <h1 className="display reveal pb-[0.22em] text-display-xl">
              Wear it
              <br />
              <span className="italic">before</span> you
              <br />
              buy it<span className="text-accent">.</span>
            </h1>

            <p className="rise copy-lg mt-8 max-w-lg text-muted-foreground">
              Photograph what you own, put outfits together, and see any piece on your own photo. Free, right in your browser.
            </p>

            <div
              className={`mt-8 flex gap-3 sm:flex-row sm:flex-wrap sm:items-start ${signedIn ? "flex-row [&>*]:flex-1 sm:[&>*]:flex-none" : "flex-col"}`}
            >
              {signedIn ? (
                <>
                  <Link
                    to="/studio"
                    className={`${primaryPill} group whitespace-nowrap py-4 sm:px-7`}
                  >
                    Open the studio
                    <ArrowUpRight className="arrow-nudge h-4 w-4" />
                  </Link>
                  <Link
                    to="/try-on"
                    className="micro inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-card px-5 py-4 sm:px-7 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] transition-transform active:scale-[0.97]"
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
                    className={`${primaryPill} group whitespace-nowrap py-4 sm:px-7`}
                  >
                    Try one free render
                    <ArrowUpRight className="arrow-nudge h-4 w-4" />
                  </a>
                  <Link
                    to="/auth"
                    className="micro inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-card px-5 py-4 sm:px-7 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] transition-transform active:scale-[0.97]"
                  >
                    Build my wardrobe
                  </Link>
                </>
              )}
            </div>
          </div>

          <figure className={softCard}>
            <div className={`${cardMedia} relative aspect-[3/4] w-full overflow-hidden bg-secondary`}>
            {/* A real body shot and the try-on Drapr made from it - only the shirt changes. */}
            <BeforeAfter
              before={heroBefore}
              after={heroAfter}
              beforeAlt="Mirror selfie in a cream striped shirt and beige trousers"
              afterAlt="The same photo with a maroon shirt draped on by Drapr"
            />
            </div>
          </figure>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-3 px-4 sm:grid-cols-3 sm:px-8">
        {HOW_IT_WORKS.map((item, index) => (
          <div
            key={item.title}
            className={`${softPanel} p-6 sm:p-8`}
          >
            <span className="micro inline-flex h-8 w-8 items-center justify-center rounded-full bg-sand text-sand-foreground">{index + 1}</span>
            <h2 className="display mt-4 text-display-xs">{item.title}</h2>
            <p className="copy mt-2 text-muted-foreground">{item.body}</p>
          </div>
        ))}
      </section>

      <section
        id="instant-try-on"
        className="mx-auto w-full max-w-[1600px] scroll-mt-24 px-4 py-12 sm:px-8 sm:py-16"
      >
        <h2 className="display text-display-sm">One free drape.</h2>
        <div className="mt-5">
          <InstantTryOn />
        </div>
      </section>

      <section>
        <div className="mx-auto w-full max-w-[1600px] px-4 pb-12 sm:px-8 sm:pb-16">
          <h2 className="display text-display-sm">Keep it in your pocket</h2>
          <p className="copy mt-3 max-w-xl text-muted-foreground">
            Add Drapr to your home screen. No app store needed.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {INSTALL_STEPS.map((guide) => (
              <div key={guide.platform} className={`${softPanel} p-6 sm:p-8`}>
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

      <section className="mx-auto w-full max-w-[1600px] px-4 pb-12 sm:px-8 sm:pb-16">
        <h2 className="display text-display-sm">FAQ</h2>
        <Accordion type="single" collapsible className={`${softPanel} mt-5 px-5 sm:px-8`}>
          {FAQS.map((faq) => (
            <AccordionItem key={faq.q} value={faq.q} className="border-border last:border-b-0">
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
