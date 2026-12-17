import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, Check, ChevronRight, Clock, Palette, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { cardMedia, primaryPill, softCard } from "@/components/atelier/page-top";
import { QuickPicks, ShuffleFit } from "@/components/atelier/shuffle-fit";
import { PagedRail } from "@/components/atelier/paged-rail";
import { PieceStack } from "@/components/atelier/piece-stack";
import { Skeleton } from "@/components/ui/skeleton";
import { accountQuery, isPendingId, stylistAdviceQuery, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";
import { hexesOf } from "@/lib/colour-shades";
import { buildStudioFeed, type Style } from "@/lib/studio-feed";

export const Route = createFileRoute("/_authenticated/studio")({
  // Starts this page's data as soon as its nav link is hovered or touched
  // (router defaultPreload: "intent"). Not awaited: the page opens at once
  // with its own loading states instead of waiting on the old page.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(wardrobeQuery);
    void context.queryClient.prefetchQuery(tryOnJobsQuery);
  },
  head: () => ({
    meta: [
      { title: "Home · Drapr" },
      {
        name: "description",
        content:
          "Your private Drapr studio: recent drapes, pieces you have not tried yet and suggested pairs from your own wardrobe.",
      },
      { property: "og:title", content: "Home · Drapr" },
      {
        property: "og:description",
        content: "Recent drapes, untried pieces and suggested pairs from your wardrobe.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudioPage,
});

function StudioPage() {
  const { data, isPending } = useQuery(wardrobeQuery);
  const { data: jobs } = useQuery(tryOnJobsQuery);
  const { data: account } = useQuery(accountQuery);
  const { data: advice } = useQuery(stylistAdviceQuery);
  // Roulette leans on the colouring read and past drape scores.
  const fitContext = useMemo(
    () => ({
      flatter: advice?.advice?.complexion?.flatter ?? [],
      avoid: advice?.advice?.complexion?.avoid ?? [],
      ratings: (jobs ?? [])
        .filter((job) => job.noteScore != null)
        .map((job) => ({ ids: job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [], score: job.noteScore! })),
    }),
    [advice, jobs],
  );
  const garments = (data?.garments ?? []).filter((garment) => !isPendingId(garment.id));
  // Roulette only rolls pieces cut for how they dress, like Try on's rails.
  const dressesAs = account?.profile?.dressesAs ?? "any";
  const wearable = garments.filter((g) => dressesAs === "any" || g.fit_for === "unisex" || g.fit_for === dressesAs);
  const feed = buildStudioFeed(garments, jobs ?? []);
  const steps = [
    { label: "Add a full-body photo", to: "/try-on", done: (data?.bodyPhotos ?? []).length > 0 },
    { label: "Add a few pieces", to: "/wardrobe", done: garments.length > 0 },
    {
      label: "Drape your first fit",
      to: "/try-on",
      done: (jobs ?? []).some((job) => job.status === "succeeded"),
    },
  ] as const;

  const [style, setStyle] = useState<Style | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const latest = feed.recent[0];
  const firstName = (account?.profile?.displayName || "").trim().split(/\s+/).find((word) => word.length > 1);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 pt-2 sm:px-8 sm:pt-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="display text-display-xs">{firstName ? `Hi, ${firstName}.` : "Hi there."}</h1>
          <p className="copy-sm mt-0.5 text-muted-foreground">Let's find your next look.</p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className={`${primaryPill} shrink-0`}>
          <Plus className="h-4 w-4" /> Add piece
        </button>
      </div>
      <GarmentDialog open={addOpen} onOpenChange={setAddOpen} />

      {/* Wide screens: the feature card and the outfit roulette share the first row, style picks below. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-x-5">
      {/* Feature card: your latest fit, or a nudge to make the first one. */}
      <Link
        to="/try-on"
        search={latest ? { view: "results" } : {}}
        className="group relative mt-5 block h-60 overflow-hidden rounded-[2rem] bg-foreground text-background shadow-[0_24px_50px_-28px_rgb(0_0_0/0.6)] sm:h-72 lg:col-start-1 lg:row-start-1 lg:h-auto lg:min-h-72"
      >
        {latest?.resultThumb ? (
          <img
            src={latest.resultThumb}
            alt=""
            className="absolute inset-y-0 right-0 h-full w-3/5 object-cover object-top transition-transform duration-700 group-hover:scale-105 lg:w-1/2"
          />
        ) : null}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-foreground from-40% via-foreground/70 to-transparent" />
        <div className="relative flex h-full max-w-[64%] flex-col justify-between p-5 sm:p-7">
          <span className="micro text-micro-sm inline-flex w-fit items-center gap-1.5 rounded-full bg-sand/20 px-3 py-1.5 text-sand">
            <Clock className="h-3 w-3" /> {latest ? "Last try-on" : "First try-on"}
          </span>
          <div>
            <p className="display text-display-sm text-background">
              {latest ? (
                <>
                  Your latest <em className="italic">look</em>.
                </>
              ) : (
                <>
                  See it on <em className="italic">you</em>.
                </>
              )}
            </p>
            <p className="copy-sm mt-1 text-background/70">
              {latest ? "Pick up where you left off." : "Your photo, your clothes, one tap."}
            </p>
          </div>
          <span className="micro inline-flex w-fit items-center gap-2 rounded-full bg-background px-4 py-2.5 text-foreground">
            {latest ? "View your look" : "Start a try-on"}
            <ArrowUpRight className="arrow-nudge h-3.5 w-3.5" />
          </span>
        </div>
      </Link>

      {/* Quick picks by style; a tap spins the roulette from that style. */}
      {isPending ? null : (
        <div className="lg:col-span-2 lg:row-start-2">
        <QuickPicks
          garments={garments}
          onPick={(picked) => {
            setStyle(picked);
            requestAnimationFrame(() => document.getElementById("roulette")?.scrollIntoView({ behavior: "smooth", block: "start" }));
          }}
        />
        </div>
      )}

      {/* A random outfit to drape, instead of shortcuts the tab bar already has. */}
      {isPending ? null : (
        <div className="lg:col-start-2 lg:row-start-1">
          <ShuffleFit garments={wearable} style={style} onClearStyle={() => setStyle(null)} context={fitContext} />
        </div>
      )}
      </div>

      <StyleProfileCard />

      {isPending || !jobs ? null : <GetStarted steps={steps} />}

      <section className="pt-8">
        {isPending ? (
          <>
            <SectionHead title="Recent drapes" />
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className={softCard}>
                  <Skeleton className={`aspect-[3/4] ${cardMedia}`} />
                  <Skeleton className="mx-1.5 my-3 h-3 w-2/3 rounded-full" />
                </div>
              ))}
            </div>
          </>
        ) : feed.recent.length === 0 ? (
          <>
            <SectionHead title="Recent drapes" />
            <p className="copy mt-3 rounded-3xl bg-card px-5 py-10 text-center text-muted-foreground">
              Nothing here yet. Pick something in Try on and see it on you.
            </p>
          </>
        ) : (
          <PagedRail
            items={feed.recent}
            rows={1}
            mobileCols={2}
            desktopCols={6}
            keyFor={(job) => job.id}
            title={<SectionHead title="Recent drapes" />}
            action={<SeeAll to="/try-on" search={{ view: "results" }} />}
            gridClassName="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
            renderItem={(job) => (
              <Link key={job.id} to="/try-on" search={{ view: "results" }} className={`group block transition-transform active:scale-[0.98] ${softCard}`}>
                <div className={`relative aspect-[3/4] overflow-hidden bg-secondary ${cardMedia}`}>
                  <img
                    src={job.resultThumb ?? ""}
                    alt={job.pieces.map((piece) => piece.name).join(", ") || "Draped fit"}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <PieceStack pieces={job.pieces} />
                </div>
                <p className="copy-sm truncate px-1.5 pb-1 pt-2.5 font-medium">
                  {job.pieces.map((piece) => piece.name).join(" + ") || job.garmentName || "Fit"}
                </p>
              </Link>
            )}
          />
        )}
      </section>

      {feed.untried.length > 0 ? (
        <section className="pt-8">
          <PagedRail
            items={feed.untried}
            rows={1}
            mobileCols={2}
            desktopCols={6}
            keyFor={(garment) => garment.id}
            title={<SectionHead title="Not tried yet" />}
            action={<SeeAll to="/wardrobe" />}
            gridClassName="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
            renderItem={(garment) => (
              <Link key={garment.id} to="/try-on" search={{ pieces: garment.id }} className={`group block transition-transform active:scale-[0.98] ${softCard}`}>
                <div className={`relative aspect-[3/4] overflow-hidden bg-secondary ${cardMedia}`}>
                  {garment.thumbSrc ? (
                    <img
                      src={garment.thumbSrc}
                      alt={garment.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <span className="micro text-muted-foreground">No image</span>
                    </div>
                  )}
                  <span className="micro absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/80 px-2.5 py-1.5 backdrop-blur">
                    <Sparkles className="h-3 w-3" /> Try
                  </span>
                </div>
                <p className="copy-sm truncate px-1.5 pb-1 pt-2.5 font-medium">{garment.name}</p>
              </Link>
            )}
          />
        </section>
      ) : null}

      {feed.pairs.length > 0 ? (
        <section className="pt-8">
          <PagedRail
            items={feed.pairs}
            rows={1}
            mobileCols={1}
            desktopCols={6}
            keyFor={(pair) => pair.key}
            title={<SectionHead title="Suggested pairs" />}
            gridClassName="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
            renderItem={(pair) => (
              <div key={pair.key} className="rounded-3xl bg-card p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
                <div className="grid grid-cols-2 gap-1.5">
                  {[pair.top, pair.bottom].map((piece, index) =>
                    piece ? (
                      <div key={piece.id} className="aspect-[3/4] overflow-hidden rounded-2xl bg-secondary">
                        {piece.thumbSrc ? (
                          <img src={piece.thumbSrc} alt={piece.name} loading="lazy" className="h-full w-full object-cover" />
                        ) : null}
                      </div>
                    ) : (
                      <div key={`empty-${index}`} className="aspect-[3/4] rounded-2xl bg-secondary" />
                    ),
                  )}
                </div>
                <div className="flex items-center gap-2 px-1.5 pb-0.5 pt-2.5">
                  <p className="copy-sm min-w-0 flex-1 truncate font-medium">
                    {pair.top.name}
                    {pair.bottom ? ` + ${pair.bottom.name}` : ""}
                  </p>
                  <Link
                    to="/try-on"
                    search={{ pieces: [pair.top.id, pair.bottom?.id].filter(Boolean).join(",") }}
                    className="micro inline-flex shrink-0 items-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-background ink-fill ink-fill-invert"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Drape
                  </Link>
                </div>
              </div>
            )}
          />
        </section>
      ) : null}
    </div>
  );
}

function SectionHead({ title }: { title: string }) {
  return <h2 className="ui-label text-base font-semibold">{title}</h2>;
}

function SeeAll({ to, search }: { to: "/try-on" | "/wardrobe"; search?: { view: "results" } }) {
  return (
    <Link
      to={to}
      search={search ?? {}}
      className="ui-label group inline-flex shrink-0 items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
    >
      See all <ChevronRight className="arrow-nudge-x h-3.5 w-3.5" />
    </Link>
  );
}

const ONBOARDING_KEY = "drapr.onboarding";

/** First-run checklist: hides once every step is done or the user dismisses it. */
function GetStarted({
  steps,
}: {
  steps: readonly { label: string; to: "/try-on" | "/wardrobe"; done: boolean }[];
}) {
  // Starts hidden so a dismissed checklist never flashes in before storage is read.
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(ONBOARDING_KEY) === "dismissed");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (dismissed || steps.every((step) => step.done)) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_KEY, "dismissed");
    } catch {
      // Private mode: it just comes back next visit.
    }
  }

  return (
    <section className="relative mt-6 rounded-3xl bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)] sm:p-6">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss getting started"
        className="absolute right-3 top-3 rounded-full bg-secondary p-2 text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
      <h2 className="display text-display-xs">Get started</h2>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.label}>
            <Link
              to={step.to}
              className={`flex items-center gap-3 rounded-2xl bg-secondary px-3 py-3 ${
                step.done ? "text-muted-foreground" : "hover:text-accent"
              }`}
            >
              <span
                className={`micro inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  step.done ? "bg-foreground text-background" : "bg-background"
                }`}
              >
                {step.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span className={`copy-sm ${step.done ? "line-through" : ""}`}>{step.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Your colouring read from the stylist, as a card that opens the full notes. */
function StyleProfileCard() {
  const { data } = useQuery(stylistAdviceQuery);
  const complexion = data?.advice?.complexion ?? null;
  const shades = complexion ? hexesOf(complexion.flatter).slice(0, 5) : [];
  return (
    <Link
      to="/stylist"
      hash="style-notes"
      className="mt-5 flex items-center gap-4 rounded-[1.75rem] bg-card p-4 transition-transform active:scale-[0.99]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sand">
        <Palette className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="ui-label block font-semibold">Style profile</span>
        <span className={`copy-sm block truncate text-muted-foreground ${complexion ? "capitalize" : ""}`}>
          {complexion
            ? [complexion.season, complexion.undertone && `${complexion.undertone} undertone`, complexion.build]
                .filter(Boolean)
                .join(" · ")
            : "Discover your colours and what suits you."}
        </span>
      </span>
      {shades.length ? (
        <span className="flex shrink-0 -space-x-1.5" aria-hidden>
          {shades.map((hex) => (
            <span key={hex} className="h-6 w-6 rounded-full ring-2 ring-card" style={{ background: hex }} />
          ))}
        </span>
      ) : (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      )}
    </Link>
  );
}
