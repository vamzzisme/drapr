import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";

import { OutfitSuggestionCard } from "@/components/atelier/outfit-suggestion-card";
import { PagedRail } from "@/components/atelier/paged-rail";
import { Skeleton } from "@/components/ui/skeleton";
import { isPendingId, accountQuery, refreshColouringInBackground, settingsQuery, stylistAdviceQuery, wardrobeQuery } from "@/lib/queries";
import { getStylistAdvice } from "@/lib/wardrobe.functions";
import { primaryPill } from "@/components/atelier/page-top";
import { ShadeChip, SwatchStack } from "@/components/atelier/colour-swatches";
import { hexesOf, parseShade, shopUrl, undertoneShades } from "@/lib/colour-shades";

/**
 * The stylist's written report - colouring, palette, pairings from the rail,
 * what to buy next. Lives on the profile beside the measurements it reads.
 */
export function StyleNotes() {
  const queryClient = useQueryClient();
  // Once per visit: make sure the colouring read matches the current photo.
  useEffect(() => refreshColouringInBackground(queryClient), [queryClient]);
  const account = useQuery(accountQuery);
  const wardrobe = useQuery(wardrobeQuery);
  const saved = useQuery(stylistAdviceQuery);
  const settings = useQuery(settingsQuery);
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
  const name = profile?.displayName?.trim() || account.data?.email?.split("@")[0] || "you";
  const garments = (wardrobe.data?.garments ?? []).filter((garment) => !isPendingId(garment.id));
  const bodyPhotos = wardrobe.data?.bodyPhotos ?? [];
  const heroSrc =
    bodyPhotos.find((photo) => photo.is_primary)?.imageSrc ??
    bodyPhotos[0]?.imageSrc ??
    profile?.avatarUrl ??
    null;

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

  return (
    <section className="pb-1 pt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="copy-sm max-w-md text-muted-foreground">
            {garments.length
              ? `Written against your measurements, your colouring and the ${garments.length} pieces in your wardrobe.`
              : "Hang a few pieces in your wardrobe and your stylist starts writing for you."}
            {report ? ` Saved ${new Date(report.createdAt).toLocaleDateString()}.` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => advice.mutate()}
          disabled={advice.isPending}
          className={`w-full sm:w-auto ${primaryPill}`}
        >
          {advice.isPending
            ? "Reading your wardrobe…"
            : data
              ? "Refresh my notes"
              : `Style ${name.split(" ")[0]}`}
        </button>
      </div>

      {topCategories.length ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {topCategories.map(([category, count]) => (
            <li key={category} className="copy-sm rounded-full bg-secondary px-3 py-1.5 capitalize">
              {category.replace(/_/g, " ")} · {count}
            </li>
          ))}
        </ul>
      ) : null}
      {colours.length ? (
        <p className="copy-sm mt-3 text-muted-foreground">
          Colours you already own: <span className="text-foreground">{colours.join(", ")}</span>
        </p>
      ) : null}

      {advice.isPending || (saved.isPending && !data) ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40 w-full rounded-[1.25rem]" />
          ))}
        </div>
      ) : null}

      {!advice.isPending && !saved.isPending && !data ? (
        <p className="copy-sm mt-4 max-w-md text-muted-foreground">
          Nothing yet. Tap the button and your stylist looks at your wardrobe, colours and measurements first.
        </p>
      ) : null}

      {data ? (
        <div className="mt-6 space-y-6">
          {data.complexion ? (
            <div className="rounded-[1.25rem] bg-background p-4 sm:p-6">
              <h2 className="ui-label text-base font-semibold">Your colouring</h2>
              <p className="copy-sm mt-2 max-w-2xl leading-relaxed text-muted-foreground">
                {data.complexion.read}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { label: "Undertone", value: data.complexion.undertone },
                  { label: "Depth", value: data.complexion.depth },
                  { label: "Contrast", value: data.complexion.contrast },
                  { label: "Colour season", value: data.complexion.season },
                  { label: "Face shape", value: data.complexion.faceShape },
                  { label: "Build", value: data.complexion.build },
                  { label: "Frame", value: data.complexion.bodyShape },
                ]
                  .filter((row) => row.value)
                  .map((row) => (
                    <div key={row.label} className="rounded-2xl bg-card px-3 py-2.5">
                      <dt className="text-[11px] font-medium text-muted-foreground">{row.label}</dt>
                      <dd className="ui-label mt-0.5 flex items-center gap-2 capitalize">
                        {row.value}
                        {row.label === "Undertone" ? (
                          <SwatchStack
                            shades={undertoneShades(row.value)}
                            size="h-4 w-4"
                            label={`${row.value} undertone shades`}
                          />
                        ) : null}
                      </dd>
                    </div>
                  ))}
              </dl>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {data.complexion.flatter.length ? (
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="ui-label font-semibold">Colours that lift you</p>
                      <SwatchStack
                        shades={hexesOf(data.complexion.flatter)}
                        label="Colours that lift you"
                      />
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {data.complexion.flatter.map((colour) => (
                        <ShadeChip key={colour} raw={colour} />
                      ))}
                    </ul>
                  </div>
                ) : null}
                {data.complexion.avoid.length ? (
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="ui-label font-semibold">Colours that flatten you</p>
                      <SwatchStack
                        shades={hexesOf(data.complexion.avoid)}
                        label="Colours that flatten you"
                      />
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {data.complexion.avoid.map((colour) => (
                        <ShadeChip key={colour} raw={colour} muted />
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          ) : !settings.data?.appearanceRead ? (
            <p className="copy-sm rounded-[1.25rem] bg-sand/60 px-4 py-3 text-sand-foreground">
              Want advice on your colouring and build too? Turn on "Read my colouring from my photo"
              in <Link to="/settings" className="underline underline-offset-4">Settings</Link>.
            </p>
          ) : heroSrc ? null : (
            <p className="copy-sm rounded-[1.25rem] bg-sand/60 px-4 py-3 text-sand-foreground">
              Add a photo of yourself in Try on and the stylist can read your colouring too.
            </p>
          )}

          {data.palette.length ? (
            <div>
              <div className="flex items-center gap-4">
                <h2 className="ui-label text-base font-semibold">Your palette</h2>
                <SwatchStack shades={hexesOf(data.palette)} size="h-7 w-7" label="Your palette" />
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {data.palette.map((colour) => (
                  <ShadeChip key={colour} raw={colour} />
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
              title={<h2 className="ui-label text-base font-semibold">Outfits from your wardrobe</h2>}
              gridClassName="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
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
              <div className="flex items-center gap-4">
                <h2 className="ui-label text-base font-semibold">Worth adding next</h2>
                <SwatchStack
                  shades={hexesOf(data.shopping.map((buy) => buy.colour ?? ""))}
                  label="Colours worth adding"
                />
              </div>
              <ul className="mt-3 space-y-2">
                {data.shopping.map((buy) => (
                  <li key={buy.item} className="flex flex-col gap-1.5 rounded-[1.25rem] bg-background p-3 pl-4 sm:flex-row sm:items-center sm:gap-6">
                    <p className="ui-label flex shrink-0 items-start gap-2 font-semibold sm:w-56">
                      {buy.colour && parseShade(buy.colour).hex ? (
                        <span
                          aria-hidden
                          className="mt-0.5 h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ background: parseShade(buy.colour).hex! }}
                        />
                      ) : null}
                      <span>
                        {buy.item}
                        {buy.colour ? (
                          <span className="text-muted-foreground"> · {parseShade(buy.colour).name}</span>
                        ) : null}
                      </span>
                    </p>
                    <div className="copy-sm flex-1 space-y-1 text-muted-foreground">
                      <p>{buy.why}</p>
                      {buy.fit ? <p className="text-foreground">Look for: {buy.fit}</p> : null}
                      {buy.pairsWith?.length ? <p>Goes with your {buy.pairsWith.join(", ")}</p> : null}
                    </div>
                    <a
                      href={shopUrl(
                        buy.search ??
                          [buy.colour ? parseShade(buy.colour).name : "", buy.item].join(" ").trim(),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ui-label mt-1 inline-flex shrink-0 items-center self-start rounded-full bg-foreground px-4 py-2 text-background sm:mt-0 sm:self-center"
                    >
                      Shop it
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {data.note ? (
            <p className="copy-sm rounded-[1.25rem] bg-sand/60 px-4 py-3 text-sand-foreground">
              {data.note}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
