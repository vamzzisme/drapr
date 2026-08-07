import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import { Skeleton } from "@/components/ui/skeleton";
import { getStylistAdvice } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/stylist")({
  head: () => ({
    meta: [
      { title: "Stylist — Drapr" },
      {
        name: "description",
        content:
          "Personal styling notes built from the pieces in your wardrobe and your own measurements.",
      },
      { property: "og:title", content: "Stylist — Drapr" },
      {
        property: "og:description",
        content: "Outfit pairings and shopping notes drawn from your wardrobe.",
      },
    ],
  }),
  component: StylistPage,
});

function StylistPage() {
  const advice = useMutation({
    mutationFn: () => getStylistAdvice({ data: undefined }),
    onError: (error: Error) => toast.error(error.message),
  });

  const data = advice.data;

  return (
    <section className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="micro flex items-center gap-2 text-muted-foreground">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
            Personal styling
          </p>
          <h1 className="display text-display-md mt-2">Stylist</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Pairings drawn from your own pieces, plus a short list of what is worth adding next.
          </p>
        </div>
        <button
          type="button"
          onClick={() => advice.mutate()}
          disabled={advice.isPending}
          className="micro w-full border border-foreground px-6 py-3 ink-fill disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent sm:w-auto"
        >
          {advice.isPending ? "Reading your wardrobe…" : data ? "Refresh notes" : "Style me"}
        </button>
      </header>

      {advice.isPending ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40 w-full" />
          ))}
        </div>
      ) : null}

      {!advice.isPending && !data ? (
        <p className="mt-10 max-w-md text-sm text-muted-foreground">
          Fill in your measurements on the account page for sharper advice, then press style me.
        </p>
      ) : null}

      {data ? (
        <div className="mt-10 space-y-12">
          {data.palette.length ? (
            <div>
              <h2 className="micro text-muted-foreground">Your palette</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {data.palette.map((colour) => (
                  <li key={colour} className="micro border border-border px-3 py-1.5 capitalize">
                    {colour}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {data.outfits.length ? (
            <div>
              <h2 className="micro text-muted-foreground">Pairings from your wardrobe</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {data.outfits.map((outfit) => (
                  <article key={outfit.title} className="border border-border p-5">
                    <h3 className="display text-display-xs">{outfit.title}</h3>
                    <ul className="mt-3 space-y-1">
                      {outfit.pieces.map((piece) => (
                        <li key={piece} className="text-sm">
                          — {piece}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-sm text-muted-foreground">{outfit.why}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {data.shopping.length ? (
            <div>
              <h2 className="micro text-muted-foreground">Worth adding next</h2>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {data.shopping.map((buy) => (
                  <li key={buy.item} className="flex flex-col gap-1 py-4 sm:flex-row sm:gap-6">
                    <p className="ui-label w-56 shrink-0">
                      {buy.item}
                      {buy.colour ? <span className="text-muted-foreground"> · {buy.colour}</span> : null}
                    </p>
                    <p className="text-sm text-muted-foreground">{buy.why}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {data.note ? (
            <p className="border-l-2 border-accent pl-4 text-sm text-muted-foreground">{data.note}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
