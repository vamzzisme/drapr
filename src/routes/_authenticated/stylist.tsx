import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";

import { ParallaxMedia } from "@/components/atelier/parallax-media";
import { OutfitSuggestionCard } from "@/components/atelier/outfit-suggestion-card";
import { PagedRail } from "@/components/atelier/paged-rail";
import { RateOutfit } from "@/components/atelier/rate-outfit";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import {
  accountQuery,
  refreshColouringInBackground,
  stylistAdviceQuery,
  wardrobeQuery,
} from "@/lib/queries";
import { getStylistAdvice } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/stylist")({
  head: () => ({
    meta: [
      { title: "Stylist - Drapr" },
      {
        name: "description",
        content:
          "Personal styling notes built from the pieces in your wardrobe and your own measurements.",
      },
      { property: "og:title", content: "Stylist - Drapr" },
      {
        property: "og:description",
        content: "Outfit pairings and shopping notes drawn from your wardrobe.",
      },
    ],
  }),
  component: StylistPage,
});

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function StylistPage() {
  const queryClient = useQueryClient();
  // Once per visit: make sure the colouring read matches the current photo.
  useEffect(() => refreshColouringInBackground(queryClient), [queryClient]);
  const account = useQuery(accountQuery);
  const wardrobe = useQuery(wardrobeQuery);
  const saved = useQuery(stylistAdviceQuery);
  const advice = useMutation({
    mutationFn: () => getStylistAdvice({ data: undefined }),
    onSuccess: (report) => {
      queryClient.setQueryData(stylistAdviceQuery.queryKey, report);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const report = advice.data ?? saved.data ?? null;
  const data = report?.advice ?? null;
  const profile = account.data?.profile ?? null;
  const name = profile?.displayName?.trim() || account.data?.email?.split("@")[0] || "You";
  const garments = wardrobe.data?.garments ?? [];
  const bodyPhotos = wardrobe.data?.bodyPhotos ?? [];
  const heroSrc =
    bodyPhotos.find((photo) => photo.is_primary)?.imageSrc ??
    bodyPhotos[0]?.imageSrc ??
    profile?.avatarUrl ??
    null;

  const measurements = [
    { label: "Height", value: profile?.heightCm ? `${profile.heightCm} cm` : null },
    { label: "Weight", value: profile?.weightKg ? `${profile.weightKg} kg` : null },
    { label: "Chest", value: profile?.chestCm ? `${profile.chestCm} cm` : null },
    { label: "Waist", value: profile?.waistCm ? `${profile.waistCm} cm` : null },
    { label: "Hips", value: profile?.hipsCm ? `${profile.hipsCm} cm` : null },
    { label: "Size", value: profile?.preferredSize ?? null },
    { label: "Shoe", value: profile?.shoeSize ?? null },
  ].filter((row) => row.value);

  const topCategories = Object.entries(
    garments.reduce<Record<string, number>>((acc, garment) => {
      const key = garment.category ?? "unfiled";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const colours = Array.from(
    new Set(garments.map((garment) => garment.colour).filter((c): c is string => !!c)),
  ).slice(0, 8);

  const loadingProfile = account.isPending || wardrobe.isPending;

  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <p className="micro text-muted-foreground">Styled for {name}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-end">
        <div className="relative">
          {loadingProfile ? (
            <Skeleton className="aspect-[3/4] w-full" />
          ) : heroSrc ? (
            <ParallaxMedia className="aspect-[3/4] w-full bg-muted" strength={10}>
              <SmartImage
                src={heroSrc}
                alt={`${name} in the fitting room`}
                loading="eager"
              />
            </ParallaxMedia>
          ) : (
            <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-4 border border-dashed border-border bg-muted/40 text-center">
              <span className="display text-display-lg text-muted-foreground">
                {initialsOf(name) || "D"}
              </span>
              <Link to="/try-on" className="micro underline-offset-4 hover:underline">
                Add a photo of yourself
              </Link>
            </div>
          )}
        </div>

        <div>
          <h1 className="display text-display-lg leading-[0.9]">{name}</h1>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            {garments.length
              ? `${garments.length} pieces on your rail. Everything below is written against your own measurements and the colours you already wear.`
              : "Your rail is empty for now. Hang a few pieces and this page starts writing for you."}
          </p>

          {measurements.length ? (
            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {measurements.map((row) => (
                <div key={row.label}>
                  <dt className="micro text-muted-foreground">{row.label}</dt>
                  <dd className="ui-label mt-1">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-8 text-sm text-muted-foreground">
              <Link to="/account" className="underline underline-offset-4">
                Add your measurements
              </Link>{" "}
              and the fit notes get a lot sharper.
            </p>
          )}

          {topCategories.length ? (
            <ul className="mt-8 flex flex-wrap gap-2">
              {topCategories.map(([category, count]) => (
                <li key={category} className="micro border border-border px-3 py-1.5 capitalize">
                  {category.replace(/_/g, " ")} · {count}
                </li>
              ))}
            </ul>
          ) : null}

          {colours.length ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Colours you already own: <span className="text-foreground">{colours.join(", ")}</span>
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => advice.mutate()}
            disabled={advice.isPending}
            className="micro mt-8 w-full border border-foreground px-6 py-3 ink-fill disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground sm:w-auto"
          >
            {advice.isPending
              ? "Reading your wardrobe…"
              : data
                ? "Refresh my notes"
                : `Style ${name.split(" ")[0]}`}
          </button>
        </div>
      </div>

      <RateOutfit />

      <div className="mt-14 flex flex-wrap items-baseline justify-between gap-3 border-t border-border pt-8">
        <h2 className="display text-display-sm">Notes for you</h2>
        {report ? (
          <p className="micro text-muted-foreground">
            Saved {new Date(report.createdAt).toLocaleDateString()}
          </p>
        ) : null}
      </div>

      {advice.isPending || (saved.isPending && !data) ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40 w-full" />
          ))}
        </div>
      ) : null}

      {!advice.isPending && !saved.isPending && !data ? (
        <p className="mt-6 max-w-md text-sm text-muted-foreground">
          Nothing written yet. Press the button above and your stylist reads the rail, your colours
          and your measurements before answering.
        </p>
      ) : null}

      {data ? (
        <div className="mt-10 space-y-12">
          {data.complexion ? (
            <div className="border border-border p-6 sm:p-8">
              <h2 className="micro text-muted-foreground">Your colouring</h2>
              <p className="copy mt-4 max-w-2xl text-base leading-relaxed">
                {data.complexion.read}
              </p>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {[
                  { label: "Undertone", value: data.complexion.undertone },
                  { label: "Depth", value: data.complexion.depth },
                  { label: "Contrast", value: data.complexion.contrast },
                ]
                  .filter((row) => row.value)
                  .map((row) => (
                    <div key={row.label}>
                      <dt className="micro text-muted-foreground">{row.label}</dt>
                      <dd className="ui-label mt-1 capitalize">{row.value}</dd>
                    </div>
                  ))}
              </dl>
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {data.complexion.flatter.length ? (
                  <div>
                    <p className="micro text-muted-foreground">Colours that lift you</p>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {data.complexion.flatter.map((colour) => (
                        <li key={colour} className="micro border border-foreground px-3 py-1.5 capitalize">
                          {colour}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {data.complexion.avoid.length ? (
                  <div>
                    <p className="micro text-muted-foreground">Colours that flatten you</p>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {data.complexion.avoid.map((colour) => (
                        <li
                          key={colour}
                          className="micro border border-dashed border-border px-3 py-1.5 capitalize text-muted-foreground"
                        >
                          {colour}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          ) : heroSrc ? null : (
            <p className="border-l-2 border-accent pl-4 text-sm text-muted-foreground">
              Add a photo of yourself in the fitting room and the stylist reads your colouring too.
            </p>
          )}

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
            <PagedRail
              items={data.outfits}
              rows={1}
              mobileCols={1}
              desktopCols={2}
              keyFor={(outfit, index) => `${outfit.title}-${index}`}
              title={<h2 className="micro text-muted-foreground">Pairings from your wardrobe</h2>}
              gridClassName="mt-4 grid gap-4 sm:grid-cols-2"
              renderItem={(outfit, index) => (
                <OutfitSuggestionCard
                  key={`${outfit.title}-${index}`}
                  outfit={outfit}
                  garments={garments}
                  bodyShot={heroSrc}
                />
              )}
            />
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
