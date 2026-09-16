import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";

import { Skeleton } from "@/components/ui/skeleton";
import { SmartImage } from "@/components/atelier/smart-image";
import { pretty } from "@/lib/queries";
import { getSharedLook } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/look/$slug")({
  head: () => ({
    meta: [
      { title: "A shared look - Drapr" },
      {
        name: "description",
        content: "Someone drafted this outfit in their digital wardrobe and shared it with you.",
      },
      { property: "og:title", content: "A shared look - Drapr" },
      {
        property: "og:description",
        content: "An outfit composed piece by piece in Drapr.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SharedLookPage,
});

function SharedLookPage() {
  const { slug } = Route.useParams();
  const { data, isPending, isError } = useQuery({
    queryKey: ["shared-look", slug],
    queryFn: () => getSharedLook({ data: { slug } }),
    retry: false,
  });

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-12 sm:px-8">
      {isPending ? (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Skeleton className="aspect-[3/4] rounded-none" />
          <Skeleton className="h-64 rounded-none" />
        </div>
      ) : isError || !data ? (
        <div className="border border-border p-10 text-center">
          <h1 className="display text-display-md">This link has been taken down</h1>
          <p className="copy mt-4 text-muted-foreground">
            The owner stopped sharing this look, or the address is mistyped.
          </p>
          <Link to="/" className="micro mt-8 inline-block border border-border px-6 py-3 ink-fill">
            Go to Drapr
          </Link>
        </div>
      ) : (
        <>
          <div className="border-b border-border pb-6">
            <p className="micro text-muted-foreground">Shared look</p>
            <h1 className="display mt-3 text-display-lg">{data.name}</h1>
            {data.notes ? <p className="copy mt-4 max-w-prose">{data.notes}</p> : null}
          </div>

          <div className="grid gap-px bg-border py-px lg:grid-cols-[2fr_1fr]">
            <div className="aspect-[3/4] overflow-hidden bg-secondary">
              <SmartImage
                src={data.hero}
                alt={data.name}
                loading="eager"
                fallback="No render for this look yet"
              />
            </div>
            <div className="grid auto-rows-fr gap-px bg-border">
              {data.pieces.map((piece) => (
                <div key={piece.id} className="flex items-center gap-4 bg-background p-4">
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-secondary">
                    <SmartImage src={piece.imageSrc} alt={piece.name} fallback={piece.name} />
                  </div>
                  <div className="min-w-0">
                    <p className="copy-sm truncate">{piece.name}</p>
                    <p className="micro mt-1 text-muted-foreground">
                      {[piece.brand, pretty(piece.category), piece.colour]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border border-border p-6">
            <p className="copy">Build your own closet. Every piece you own, ready to drape.</p>
            <Link to="/" className="micro border border-foreground px-6 py-3 ink-fill">
              Open Drapr
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
