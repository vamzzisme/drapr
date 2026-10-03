import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";

import { ClosetStats } from "@/components/atelier/closet-stats";
import { PagedRail } from "@/components/atelier/paged-rail";
import { Skeleton } from "@/components/ui/skeleton";
import { pretty, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";
import { buildStudioFeed } from "@/lib/studio-feed";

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
      { title: "Studio - Your Drapr closet at a glance" },
      {
        name: "description",
        content:
          "Your private Drapr studio: recent drapes, pieces you have not tried yet and suggested pairs from your own wardrobe.",
      },
      { property: "og:title", content: "Studio - Your Drapr closet at a glance" },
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
  const garments = data?.garments ?? [];
  const looks = data?.outfits ?? [];
  const photos = data?.bodyPhotos ?? [];
  const feed = buildStudioFeed(garments, jobs ?? []);

  const stats = [
    { label: "Pieces catalogued", value: garments.length },
    { label: "Looks composed", value: looks.length },
    { label: "Body shots", value: photos.length },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-8 sm:pt-8">

      <header className="border-b border-border pb-6">
        <h1 className="display text-display-md">Home</h1>
        <p className="copy mt-3 max-w-xl text-muted-foreground">
          Everything you own, everything you have draped, and what to try next.
        </p>
      </header>

      <section className="grid grid-cols-1 border-b border-border sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="border-b border-border px-0 py-8 last:border-b-0 sm:border-b-0 sm:border-r sm:px-8 sm:py-10 sm:first:pl-0 last:sm:border-r-0"
          >
            <p className="display text-display-md">{String(stat.value).padStart(2, "0")}</p>
            <p className="micro mt-3 text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </section>

      <section className="py-12 sm:py-16">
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
                    src={job.resultThumb ?? ""}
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

      {feed.untried.length > 0 ? (
        <section className="border-t border-border py-12 sm:py-16">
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
                </div>
                <p className="copy-sm mt-3 truncate font-medium">{garment.name}</p>
                <p className="micro mt-1 text-muted-foreground">{pretty(garment.category)}</p>
              </Link>
            )}
          />
        </section>
      ) : null}

      {feed.pairs.length > 0 ? (
        <section className="border-t border-border py-12 sm:py-16">
          <PagedRail
            items={feed.pairs}
            rows={1}
            mobileCols={2}
            desktopCols={4}
            keyFor={(pair) => pair.key}
            title={<h2 className="display text-display-sm">Suggested pairs</h2>}
            gridClassName="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 md:snap-none md:overflow-hidden md:pb-0"
            renderItem={(pair) => (
              <div
                key={pair.key}
                className="w-[calc(50%-0.5rem)] shrink-0 snap-start border border-border bg-background p-4 md:snap-align-none lg:w-[calc(25%-0.75rem)]"
              >
                <div className="grid grid-cols-2 gap-px bg-border">
                  {[pair.top, pair.bottom].map((piece, index) =>
                    piece ? (
                      <div key={piece.id} className="aspect-[3/4] overflow-hidden bg-secondary">
                        {piece.thumbSrc ? (
                          <img
                            src={piece.thumbSrc}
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
                        <span className="micro text-muted-foreground">-</span>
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
                  search={{ pieces: [pair.top.id, pair.bottom?.id].filter(Boolean).join(",") }}
                  className="micro mt-3 inline-flex w-full items-center justify-center border border-foreground px-4 py-3 ink-fill"
                >
                  Drape this
                </Link>
              </div>
            )}
          />
        </section>
      ) : null}

      <ClosetStats />
    </div>
  );
}
