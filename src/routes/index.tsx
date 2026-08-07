import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import heroModelA from "@/assets/hero-model-a.jpg";
import heroModelB from "@/assets/hero-model-b.jpg";
import { Skeleton } from "@/components/ui/skeleton";
import { pretty, wardrobeQuery } from "@/lib/queries";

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
        <div className="mx-auto grid w-full max-w-[1600px] gap-10 px-4 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-end lg:gap-14">
          <div>
            <p className="micro reveal flex items-center gap-2 text-muted-foreground">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
              Digital wardrobe / Fitting room
            </p>
            <h1 className="display reveal mt-5 pb-[0.08em] text-display-xl sm:mt-6">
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
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/try-on"
                className="micro inline-flex items-center justify-center gap-2 border border-foreground px-7 py-4 ink-fill"
              >
                Open the fitting room
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <figure className="relative overflow-hidden bg-secondary">
              <img
                src={heroModelA}
                alt="Editorial portrait of a model in an oversized draped wool coat"
                width={768}
                height={1024}
                className="h-full w-full object-cover grayscale"
              />
              <span aria-hidden className="pointer-events-none absolute inset-0 hero-grain" />
            </figure>
            <figure className="relative mt-8 overflow-hidden bg-secondary sm:mt-14">
              <img
                src={heroModelB}
                alt="Editorial photograph of a model in a flowing shirt and tailored trousers"
                width={768}
                height={1024}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span aria-hidden className="pointer-events-none absolute inset-0 hero-grain" />
            </figure>
          </div>
        </div>
      </section>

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

      <section className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4 sm:gap-6">
          <h2 className="display text-display-sm">On the rail</h2>
          <Link to="/wardrobe" className="micro shrink-0 text-muted-foreground hover:text-foreground">
            All pieces →
          </Link>
        </div>

        {isPending ? (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="-ml-px -mt-px border border-border p-2 sm:p-3">
                <Skeleton className="aspect-[3/4] rounded-none" />
                <Skeleton className="mt-3 h-3 w-2/3 rounded-none" />
                <Skeleton className="mt-2 h-3 w-1/3 rounded-none" />
              </div>
            ))}
          </div>
        ) : garments.length === 0 ? (
          <p className="copy py-12 text-muted-foreground sm:py-16">
            Nothing hanging yet. Add your first piece from the wardrobe.
          </p>
        ) : (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {garments.slice(0, 10).map((garment) => (
              <Link
                key={garment.id}
                to="/try-on"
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
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
