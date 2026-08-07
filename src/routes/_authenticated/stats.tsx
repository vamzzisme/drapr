import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ClosetTabs } from "@/components/atelier/closet-tabs";
import { SmartImage } from "@/components/atelier/smart-image";
import { pretty, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/stats")({
  head: () => ({
    meta: [
      { title: "Wardrobe stats — Drapr" },
      {
        name: "description",
        content:
          "See what you actually wear: renders per piece, neglected garments, and how your rail splits across colour, season and occasion.",
      },
      { property: "og:title", content: "Wardrobe stats — Drapr" },
      {
        property: "og:description",
        content: "Renders per piece, neglected garments and the shape of your rail.",
      },
    ],
  }),
  component: StatsPage,
});

type Bar = { label: string; count: number };

function Bars({ title, rows }: { title: string; rows: Bar[] }) {
  const top = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="border border-border p-5">
      <h2 className="micro text-muted-foreground">{title}</h2>
      <ul className="mt-4 space-y-3">
        {rows.length === 0 ? (
          <li className="copy-sm text-muted-foreground">Nothing on the rail yet.</li>
        ) : (
          rows.map((row) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="copy-sm truncate capitalize">{row.label}</span>
                <span className="micro text-muted-foreground">{row.count}</span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-secondary">
                <div
                  className="h-full bg-foreground"
                  style={{ width: `${(row.count / top) * 100}%` }}
                />
              </div>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

function tally(values: string[]): Bar[] {
  const map = new Map<string, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return [...map.entries()]
    .map(([label, count]) => ({ label: pretty(label), count }))
    .sort((a, b) => b.count - a.count);
}

function StatsPage() {
  const { data, isPending } = useQuery(wardrobeQuery);
  const { data: jobs } = useQuery(tryOnJobsQuery);

  const garments = useMemo(() => data?.garments ?? [], [data]);
  const outfits = data?.outfits ?? [];

  // "Wears" = every time a piece appeared in a successful render.
  const wears = useMemo(() => {
    const map = new Map<string, number>();
    for (const job of jobs ?? []) {
      if (job.status !== "succeeded") continue;
      const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
      for (const id of ids) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [jobs]);

  const ranked = useMemo(
    () =>
      garments
        .map((garment) => ({ garment, count: wears.get(garment.id) ?? 0 }))
        .sort((a, b) => b.count - a.count),
    [garments, wears],
  );

  const neglected = ranked.filter((row) => row.count === 0).slice(0, 8);
  const mostWorn = ranked.filter((row) => row.count > 0).slice(0, 6);
  const totalWears = [...wears.values()].reduce((sum, count) => sum + count, 0);
  const coverage = garments.length
    ? Math.round(((garments.length - neglected.length) / garments.length) * 100)
    : 0;

  const headline = [
    { label: "Pieces on the rail", value: garments.length },
    { label: "Looks composed", value: outfits.length },
    { label: "Renders logged", value: totalWears },
    { label: "Rail actually used", value: `${coverage}%` },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-8 sm:py-12">
      <ClosetTabs />

      <div className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">What you actually reach for</p>
        <h1 className="display mt-3 text-display-lg">Stats</h1>
      </div>

      {isPending ? (
        <div className="grid gap-px bg-border py-8 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-none" />
          ))}
        </div>
      ) : (
        <div className="my-8 grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          {headline.map((item) => (
            <div key={item.label} className="bg-background p-6">
              <p className="display text-display-md">{item.value}</p>
              <p className="micro mt-2 text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Bars title="By category" rows={tally(garments.map((item) => item.category))} />
        <Bars title="By season" rows={tally(garments.map((item) => item.season))} />
        <Bars title="By occasion" rows={tally(garments.map((item) => item.occasion))} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="border border-border p-5">
          <h2 className="micro text-muted-foreground">Most draped pieces</h2>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {mostWorn.length === 0 ? (
              <p className="copy-sm col-span-full text-muted-foreground">
                Render a look and this fills in.
              </p>
            ) : (
              mostWorn.map(({ garment, count }) => (
                <div key={garment.id}>
                  <div className="aspect-[3/4] overflow-hidden bg-secondary">
                    <SmartImage src={garment.imageSrc} alt={garment.name} fallback={garment.name} />
                  </div>
                  <p className="copy-sm mt-2 truncate">{garment.name}</p>
                  <p className="micro text-muted-foreground">
                    {count} render{count === 1 ? "" : "s"}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="border border-border p-5">
          <h2 className="micro text-muted-foreground">Still untouched</h2>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {neglected.length === 0 ? (
              <p className="copy-sm col-span-full text-muted-foreground">
                Every piece has been on a render. Rare.
              </p>
            ) : (
              neglected.map(({ garment }) => (
                <div key={garment.id}>
                  <div className="aspect-[3/4] overflow-hidden bg-secondary opacity-70">
                    <SmartImage src={garment.imageSrc} alt={garment.name} fallback={garment.name} />
                  </div>
                  <p className="copy-sm mt-2 truncate">{garment.name}</p>
                  <p className="micro text-muted-foreground">never draped</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
