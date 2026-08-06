import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import { pretty, wardrobeQuery } from "@/lib/queries";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ATELIER — AI Virtual Try-On & Digital Wardrobe" },
      {
        name: "description",
        content:
          "Catalogue every piece you own, compose looks, and see clothes on your own photo with free AI try-on. No account required.",
      },
      { property: "og:title", content: "ATELIER — AI Virtual Try-On & Digital Wardrobe" },
      {
        property: "og:description",
        content: "A digital wardrobe and AI fitting room for everything you own.",
      },
    ],
  }),
  component: StudioPage,
});

function StudioPage() {
  const { data } = useQuery(wardrobeQuery);
  const garments = data?.garments ?? [];
  const looks = data?.outfits ?? [];
  const photos = data?.bodyPhotos ?? [];

  const stats = [
    { label: "Pieces catalogued", value: garments.length },
    { label: "Looks composed", value: looks.length },
    { label: "Body shots", value: photos.length },
  ];

  return (
    <div>
      <section className="border-b border-border">
        <div className="mx-auto w-full max-w-[1600px] px-5 pb-16 pt-14 sm:px-8 sm:pt-20">
          <p className="micro reveal text-muted-foreground">
            Digital wardrobe / Fitting room / Free tier
          </p>
          <h1 className="display reveal mt-6 text-[clamp(3.5rem,13vw,13rem)]">
            Wear it
            <br />
            <span className="italic">before</span> you
            <br />
            buy it<span className="text-accent">.</span>
          </h1>

          <div className="mt-12 grid gap-10 border-t border-border pt-8 lg:grid-cols-[1.1fr_1fr]">
            <p className="rise max-w-xl text-lg leading-relaxed text-muted-foreground">
              Photograph what you own. Compose looks from it. Then drop any garment onto your own
              body shot and let the try-on engine render the fit — no subscription, no account, no
              guessing in a badly lit changing room.
            </p>
            <div className="flex flex-wrap items-start gap-3">
              <Link
                to="/wardrobe"
                className="micro group inline-flex items-center gap-2 bg-foreground px-7 py-4 text-background transition-opacity hover:opacity-85"
              >
                Build the wardrobe
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/try-on"
                className="micro inline-flex items-center gap-2 border border-foreground px-7 py-4 transition-colors hover:bg-foreground hover:text-background"
              >
                Open the fitting room
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="grid border-b border-border sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="border-border px-5 py-10 sm:border-r sm:px-8 last:sm:border-r-0">
            <p className="display text-7xl">{String(stat.value).padStart(2, "0")}</p>
            <p className="micro mt-3 text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-8">
        <div className="flex items-end justify-between gap-6 border-b border-border pb-4">
          <h2 className="display text-5xl">Latest arrivals</h2>
          <Link to="/wardrobe" className="micro text-muted-foreground hover:text-foreground">
            All pieces →
          </Link>
        </div>

        {garments.length === 0 ? (
          <p className="py-16 text-sm text-muted-foreground">
            Nothing hanging yet. Add your first piece from the wardrobe.
          </p>
        ) : (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {garments.slice(0, 10).map((garment) => (
              <Link
                key={garment.id}
                to="/try-on"
                className="group -ml-px -mt-px border border-border bg-background p-3 transition-colors hover:bg-secondary"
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
                <p className="mt-3 truncate text-sm font-medium">{garment.name}</p>
                <p className="micro mt-1 text-muted-foreground">{pretty(garment.category)}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
