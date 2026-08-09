import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import heroModelA from "@/assets/hero-model-a.jpg";
import { InstantTryOn } from "@/components/atelier/instant-tryon";
import { PagedRail } from "@/components/atelier/paged-rail";
import { ParallaxMedia } from "@/components/atelier/parallax-media";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Skeleton } from "@/components/ui/skeleton";
import { accountQuery, pretty, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";
import { buildStudioFeed } from "@/lib/studio-feed";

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

const FAQS = [
  {
    q: "What exactly does the free render do?",
    a: "You give it a photo of yourself and a photo of a garment. The model redraws your photo with that piece actually draped on your body, including fabric fall, shadows and fit. It is not a sticker pasted on top.",
  },
  {
    q: "Do I need an account?",
    a: "Not for the first render. Sign in when you want to keep results, catalogue what you own, compose looks and get styling reads on your colouring.",
  },
  {
    q: "What photo works best?",
    a: "Stand front on, full body, plain background, even light, arms slightly away from your sides. For the garment, a flat lay or clean product shot beats a crowded photo.",
  },
  {
    q: "Where do my photos go?",
    a: "They are sent to the render engine and returned to your screen. The free demo keeps nothing on your device beyond the current page, and signed-in wardrobes are locked to your account only.",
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
  head: () => ({
    meta: [
      { title: "Drapr — AI Virtual Try-On & Digital Wardrobe" },
      {
        name: "description",
        content:
          "Catalogue every piece you own, compose looks, and see clothes on your own photo with free AI try-on. No account required.",
      },
      { property: "og:title", content: "Drapr — AI Virtual Try-On & Digital Wardrobe" },
      {
        property: "og:description",
        content: "A digital wardrobe and AI fitting room for everything you own.",
      },
    ],
  }),
  component: StudioPage,
});

function StudioPage() {
  const { data, isPending } = useQuery(wardrobeQuery);
  const { data: account } = useQuery(accountQuery);
  const garments = data?.garments ?? [];
  const looks = data?.outfits ?? [];
  const photos = data?.bodyPhotos ?? [];
  const signedIn = Boolean(account?.signedIn);
  const { data: jobs } = useQuery({ ...tryOnJobsQuery, enabled: signedIn });
  const feed = buildStudioFeed(garments, jobs ?? []);

  const stats = [
    { label: "Pieces catalogued", value: garments.length },
    { label: "Looks composed", value: looks.length },
    { label: "Body shots", value: photos.length },
  ];

  return (
    <div>
      <section className="border-b border-border">
        <div className="mx-auto grid w-full max-w-[1600px] items-center gap-8 px-4 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-10">
          <div>
            <h1 className="display reveal pb-[0.08em] text-display-xl">
              Wear it
              <br />
              <span className="italic">before</span> you
              <br />
              buy it<span className="text-accent">.</span>
            </h1>

            <p className="rise copy-lg mt-8 max-w-lg text-muted-foreground">
              Photograph what you own, compose looks from it, then drape any piece over your own
              body shot.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
              <Link
                to="/wardrobe"
                className="micro group inline-flex items-center justify-center gap-2 bg-foreground px-7 py-4 text-background ink-fill ink-fill-invert"
              >
                Build the wardrobe
                <ArrowUpRight className="arrow-nudge h-4 w-4" />
              </Link>
              <Link
                to="/try-on"
                className="micro inline-flex items-center justify-center gap-2 border border-foreground px-7 py-4 ink-fill"
              >
                Open the fitting room
              </Link>
            </div>
          </div>

          <figure className="relative aspect-[3/4] w-full bg-secondary">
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
          </figure>
        </div>
      </section>

      {signedIn ? (
      <section className="grid grid-cols-1 border-b border-border sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="border-b border-border px-4 py-8 last:border-b-0 sm:border-b-0 sm:border-r sm:px-8 sm:py-10 last:sm:border-r-0"
          >
            <p className="display text-display-md">{String(stat.value).padStart(2, "0")}</p>
            <p className="micro mt-3 text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </section>
      ) : null}

      {signedIn ? (
        <section className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
          {isPending ? (
            <>
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4 sm:gap-6">
              <h2 className="display text-display-sm">Your recent drapes</h2>
            </div>
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="-ml-px -mt-px border border-border p-2 sm:p-3">
                  <Skeleton className="aspect-[3/4] rounded-none" />
                  <Skeleton className="mt-3 h-3 w-2/3 rounded-none" />
                </div>
              ))}
            </div>
            </>
          ) : feed.recent.length === 0 ? (
            <>
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4 sm:gap-6">
              <h2 className="display text-display-sm">Your recent drapes</h2>
            </div>
            <p className="copy py-12 text-muted-foreground sm:py-16">
              No renders yet. Stage a piece in the fitting room and drape it.
            </p>
            </>
          ) : (
            <PagedRail
              items={feed.recent}
              rows={1}
              mobileCols={2}
              desktopCols={5}
              keyFor={(job) => job.id}
              title={<h2 className="display text-display-sm">Your recent drapes</h2>}
              action={
                <Link
                  to="/try-on"
                  className="micro group inline-flex shrink-0 items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  Fitting room
                  <span className="arrow-nudge-x inline-block">→</span>
                </Link>
              }
              gridClassName="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
              renderItem={(job) => (
                <Link
                  key={job.id}
                  to="/try-on"
                  className="group -ml-px -mt-px border border-border bg-background p-2 transition-colors hover:bg-secondary sm:p-3"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-secondary">
                    <img
                      src={job.resultSrc ?? ""}
                      alt={job.pieces.map((piece) => piece.name).join(", ") || "Rendered fit"}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  </div>
                  <p className="copy-sm mt-3 truncate font-medium">
                    {job.pieces.map((piece) => piece.name).join(" + ") || job.garmentName || "Fit"}
                  </p>
                  <p className="micro mt-1 text-muted-foreground">
                    {job.pieces.length || 1} {job.pieces.length === 1 ? "piece" : "pieces"}
                  </p>
                </Link>
              )}
            />
          )}
        </section>
      ) : null}

      {signedIn && feed.untried.length > 0 ? (
        <section className="border-t border-border">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
            <PagedRail
              items={feed.untried}
              rows={1}
              mobileCols={2}
              desktopCols={5}
              keyFor={(garment) => garment.id}
              title={<h2 className="display text-display-sm">Not tried yet</h2>}
              action={
                <Link
                  to="/wardrobe"
                  className="micro group inline-flex shrink-0 items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  All pieces
                  <span className="arrow-nudge-x inline-block">→</span>
                </Link>
              }
              gridClassName="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
              renderItem={(garment) => (
                <Link
                  key={garment.id}
                  to="/try-on"
                  search={{ pieces: garment.id }}
                  className="group -ml-px -mt-px border border-border bg-background p-2 transition-colors hover:bg-secondary sm:p-3"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-secondary">
                    {garment.imageSrc ? (
                      <img
                        src={garment.imageSrc}
                        alt={garment.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <span className="micro text-muted-foreground">No image</span>
                      </div>
                    )}
                  </div>
                  <p className="copy-sm mt-3 truncate font-medium">{garment.name}</p>
                  <p className="micro mt-1 text-muted-foreground">{pretty(garment.category)}</p>
                </Link>
              )}
            />
          </div>
        </section>
      ) : null}

      {signedIn && feed.pairs.length > 0 ? (
        <section className="border-t border-border bg-secondary">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
            <PagedRail
              items={feed.pairs}
              rows={1}
              mobileCols={2}
              desktopCols={4}
              keyFor={(pair) => pair.key}
              title={<h2 className="display text-display-sm">Suggested pairs</h2>}
              gridClassName="mt-8 grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4"
              renderItem={(pair) => (
                <div key={pair.key} className="bg-background p-4">
                  <div className="grid grid-cols-2 gap-px bg-border">
                    {[pair.top, pair.bottom].map((piece, index) =>
                      piece ? (
                        <div key={piece.id} className="aspect-[3/4] overflow-hidden bg-secondary">
                          {piece.imageSrc ? (
                            <img
                              src={piece.imageSrc}
                              alt={piece.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                      ) : (
                        <div
                          key={`empty-${index}`}
                          className="flex aspect-[3/4] items-center justify-center bg-secondary"
                        >
                          <span className="micro text-muted-foreground">—</span>
                        </div>
                      ),
                    )}
                  </div>
                  <p className="copy-sm mt-3 truncate font-medium">
                    {pair.top.name}
                    {pair.bottom ? ` + ${pair.bottom.name}` : ""}
                  </p>
                  <Link
                    to="/try-on"
                    search={{
                      pieces: [pair.top.id, pair.bottom?.id].filter(Boolean).join(","),
                    }}
                    className="micro mt-3 inline-flex w-full items-center justify-center border border-foreground px-4 py-3 ink-fill"
                  >
                    Drape this
                  </Link>
                </div>
              )}
            />
          </div>
        </section>
      ) : null}

      {!signedIn ? (
        <>
          <section
            id="instant-try-on"
            className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
              <h2 className="display text-display-sm">One free render. No account.</h2>
              <p className="micro text-muted-foreground">Two photos in, one fit out</p>
            </div>
            <div className="mt-8">
              <InstantTryOn />
            </div>
          </section>

          <section className="border-y border-border bg-secondary">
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
        </>
      ) : null}
    </div>
  );
}
