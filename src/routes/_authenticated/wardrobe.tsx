import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Heart, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { IconAction } from "@/components/atelier/icon-action";
import { PagedRail } from "@/components/atelier/paged-rail";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isPendingId, CATEGORIES, deleteWithUndo, optimistic, pretty, wardrobeQuery, type WardrobeData } from "@/lib/queries";
import { repairUnsupportedGarments } from "@/lib/avif-repair";
import { favouriteGarment, removeGarment } from "@/lib/wardrobe.functions";
import type { Garment } from "@/lib/wardrobe.server";
import { haptic } from "@/lib/haptics";
import { extractLink } from "@/lib/utils";

/** Android "Share to Drapr" (manifest share_target) lands here with these. */
type SharedSearch = { title?: string | undefined; text?: string | undefined; url?: string | undefined };

export const Route = createFileRoute("/_authenticated/wardrobe")({
  validateSearch: (search: Record<string, unknown>): SharedSearch => {
    const pick = (value: unknown) => (typeof value === "string" && value ? value.slice(0, 2000) : undefined);
    return { title: pick(search["title"]), text: pick(search["text"]), url: pick(search["url"]) };
  },
  // Starts this page's data as soon as its nav link is hovered or touched
  // (router defaultPreload: "intent"). Not awaited: the page opens at once
  // with its own loading states instead of waiting on the old page.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(wardrobeQuery);
  },
  head: () => ({
    meta: [
      { title: "Wardrobe · Drapr" },
      {
        name: "description",
        content:
          "Catalogue every garment you own with brand, colour, season and occasion, and keep the photos in one private closet.",
      },
      { property: "og:title", content: "Wardrobe · Drapr" },
      {
        property: "og:description",
        content: "Your full digital closet: photograph, tag and organise everything you own.",
      },
    ],
  }),
  component: WardrobePage,
});

type Filter = "all" | (typeof CATEGORIES)[number] | "favourites";

function WardrobePage() {
  const { data, isLoading } = useQuery(wardrobeQuery);
  const queryClient = useQueryClient();

  // Older imports were saved as AVIF, which the try-on engines cannot read.
  // Re-encode them to PNG in the background the first time they show up here.
  useEffect(() => {
    if (!data?.garments?.length) return;
    void repairUnsupportedGarments(data.garments.filter((g) => !isPendingId(g.id))).then((changed) => {
      if (changed) queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
    });
  }, [data?.garments, queryClient]);
  const [filter, setFilter] = useState<Filter>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Garment | null>(null);
  const [sharedLink, setSharedLink] = useState<string | null>(null);

  // A product shared from a shopping app: open the new-piece dialog with its
  // link and clear the share fields from the address bar.
  const shared = Route.useSearch();
  const navigate = useNavigate();
  useEffect(() => {
    const link = extractLink([shared.url, shared.text, shared.title].filter(Boolean).join(" "));
    if (!shared.url && !shared.text && !shared.title) return;
    void navigate({ to: "/wardrobe", search: {}, replace: true });
    if (!link) return;
    setEditing(null);
    setSharedLink(link);
    setDialogOpen(true);
  }, [shared.url, shared.text, shared.title, navigate]);

  const garments = data?.garments ?? [];

  const visible = useMemo(() => {
    if (filter === "all") return garments;
    if (filter === "favourites") return garments.filter((item) => item.is_favourite);
    return garments.filter((item) => item.category === filter);
  }, [garments, filter]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["wardrobe"] });

  const favourite = useMutation({
    mutationFn: (id: string) => favouriteGarment({ data: { id } }),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ["wardrobe"] });
      const previous = queryClient.getQueryData(wardrobeQuery.queryKey);
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old
          ? {
              ...old,
              garments: old.garments.map((item) =>
                item.id === id ? { ...item, is_favourite: !item.is_favourite } : item,
              ),
            }
          : old,
      );
      return { previous };
    },
    onError: (error: Error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(wardrobeQuery.queryKey, context.previous);
      toast.error(error.message);
    },
    onSettled: () => void invalidate(),
  });

  const withoutGarment = (old: WardrobeData, id: string): WardrobeData => ({
    ...old,
    garments: old.garments.filter((item) => item.id !== id),
    outfits: old.outfits.map((outfit) => ({
      ...outfit,
      pieces: outfit.pieces.filter((piece) => piece.id !== id),
    })),
  });
  const destroy = useMutation({
    mutationFn: (id: string) => removeGarment({ data: { id } }),
    ...optimistic(queryClient, wardrobeQuery.queryKey, withoutGarment),
  });

  const filters: Filter[] = ["all", "favourites", ...CATEGORIES];

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-8 sm:py-8">
      {/* Title and Add piece always share one row, on every screen. */}
      <div className="flex items-end justify-between gap-3 border-b border-border pb-6 sm:gap-6">
        <div className="min-w-0">
          <h1 className="display text-display-lg">The Wardrobe</h1>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
          className="micro inline-flex shrink-0 items-center justify-center gap-2 bg-foreground px-4 py-3 text-background ink-fill ink-fill-invert sm:px-6 sm:py-4"
        >
          <Plus className="h-4 w-4" /> Add piece
        </button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-6 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {filters.map((value) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={`micro shrink-0 whitespace-nowrap border px-4 py-2 transition-colors ${
              filter === value
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {pretty(value)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="-ml-px -mt-px border border-border p-2 sm:p-3">
              <Skeleton className="aspect-[3/4] rounded-none" />
              <Skeleton className="mt-3 h-3 w-2/3 rounded-none" />
              <Skeleton className="mt-2 h-3 w-1/2 rounded-none" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="border border-dashed border-border px-5 py-16 text-center sm:px-8 sm:py-24">
          <p className="display text-display-sm">Nothing here yet.</p>
          <p className="copy mt-3 text-muted-foreground">
            Add your first piece to get started.
          </p>
        </div>
      ) : (
        <PagedRail
          items={visible}
          rows={2}
          mobileCols={2}
          desktopCols={5}
          keyFor={(garment) => garment.id}
          gridClassName="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
          renderItem={(garment) => (
            <article
              key={garment.id}
              aria-busy={isPendingId(garment.id) || undefined}
              className="group relative -ml-px -mt-px border border-border bg-background p-2 sm:p-3"
            >
              {/* Shown instantly from the local photo; actions unlock once it's saved. */}
              {isPendingId(garment.id) ? (
                <div className="absolute inset-0 z-10 flex items-end bg-background/40 p-3">
                  <span className="micro animate-pulse bg-background px-2 py-1">Saving…</span>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setEditing(garment);
                  setDialogOpen(true);
                }}
                aria-label={`Edit ${garment.name}`}
                className="block aspect-[3/4] w-full overflow-hidden bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              >
                <SmartImage
                  src={garment.thumbSrc}
                  alt={garment.name}
                  imgClassName="transition-transform duration-700 group-hover:scale-105"
                />
              </button>

              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="copy-sm truncate font-medium">{garment.name}</p>
                  <p className="micro mt-1 truncate text-muted-foreground">
                    {[garment.brand, pretty(garment.category), garment.colour]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => {
                        haptic();
                        favourite.mutate(garment.id);
                      }}
                      aria-label={garment.is_favourite ? "Remove from favourites" : "Add to favourites"}
                      className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Heart
                        className={`h-4 w-4 ${garment.is_favourite ? "fill-accent text-accent" : ""}`}
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="micro rounded-none border border-border bg-foreground text-background">
                    {garment.is_favourite ? "Remove from favourites" : "Add to favourites"}
                  </TooltipContent>
                </Tooltip>
              </div>

              <div className="mt-3 flex gap-2 opacity-100 transition-opacity focus-within:opacity-100 md:opacity-0 md:group-hover:opacity-100">
                <button
                  onClick={() => {
                    setEditing(garment);
                    setDialogOpen(true);
                  }}
                  className="micro inline-flex flex-1 items-center justify-center gap-1.5 border border-border py-2 hover:border-foreground"
                >
                  <Pencil className="h-3 w-3" /> Edit
                </button>
                <IconAction
                  tip="Delete piece"
                  onClick={() =>
                    deleteWithUndo(
                      queryClient,
                      wardrobeQuery.queryKey,
                      (old: WardrobeData) => withoutGarment(old, garment.id),
                      "Piece deleted",
                      () => destroy.mutate(garment.id),
                    )
                  }
                  className="px-3 py-2 text-muted-foreground hover:border-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </IconAction>
              </div>
            </article>
          )}
        />
      )}

      <GarmentDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setSharedLink(null);
        }}
        garment={editing}
        sharedLink={sharedLink}
      />
    </div>
  );
}
