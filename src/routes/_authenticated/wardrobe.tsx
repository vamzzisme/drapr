import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Heart, LayoutGrid, MoreVertical, Pencil, Plus, Search, Shirt, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { SmartImage } from "@/components/atelier/smart-image";
import { PageTop, primaryPill, softCard } from "@/components/atelier/page-top";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { parseShade } from "@/lib/colour-shades";
import {
  isPendingId,
  CATEGORIES,
  deleteWithUndo,
  optimistic,
  pretty,
  wardrobeQuery,
  type WardrobeData,
} from "@/lib/queries";
import { repairUnsupportedGarments } from "@/lib/avif-repair";
import { favouriteGarment, removeGarment } from "@/lib/wardrobe.functions";
import type { Garment } from "@/lib/wardrobe.server";
import { haptic } from "@/lib/haptics";
import { extractLink } from "@/lib/utils";

/** Android "Share to Drapr" (manifest share_target) lands here with these. */
type SharedSearch = {
  title?: string | undefined;
  text?: string | undefined;
  url?: string | undefined;
};

export const Route = createFileRoute("/_authenticated/wardrobe")({
  validateSearch: (search: Record<string, unknown>): SharedSearch => {
    const pick = (value: unknown) =>
      typeof value === "string" && value ? value.slice(0, 2000) : undefined;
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
    void repairUnsupportedGarments(data.garments.filter((g) => !isPendingId(g.id))).then(
      (changed) => {
        if (changed) queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      },
    );
  }, [data?.garments, queryClient]);
  const [filter, setFilter] = useState<Filter>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Garment | null>(null);
  const [sharedLink, setSharedLink] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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
    const needle = query.trim().toLowerCase();
    return garments.filter(
      (item) =>
        (filter === "all" ||
          (filter === "favourites" ? item.is_favourite : item.category === filter)) &&
        (!needle ||
          [item.name, item.brand, item.colour].some((text) =>
            text?.toLowerCase().includes(needle),
          )),
    );
  }, [garments, filter, query]);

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
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-6 sm:px-8 sm:pb-10">
      <PageTop
        title="Wardrobe"
        note={
          isLoading ? "\u00a0" : `${garments.length} ${garments.length === 1 ? "piece" : "pieces"}`
        }
        action={
          <button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
            className={primaryPill}
          >
            <Plus className="h-4 w-4" /> Add piece
          </button>
        }
      />

      <label className="flex items-center gap-3 rounded-full bg-card px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-border/70 focus-within:ring-foreground">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search your pieces"
          aria-label="Search your pieces"
          className="copy min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </label>

      {/* Category tiles: each shows a piece from that category, so the row is your own closet. */}
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-5 pt-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {filters.map((value) => {
          const active = filter === value;
          const sample =
            value === "all" || value === "favourites"
              ? null
              : garments.find((item) => item.category === value && item.thumbSrc);
          return (
            <button
              key={value}
              onClick={() => setFilter(value)}
              aria-pressed={active}
              className="flex w-16 shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl transition-all ${
                  active
                    ? "bg-foreground text-background shadow-[0_8px_20px_-10px_rgb(0_0_0/0.5)]"
                    : "bg-card text-foreground ring-1 ring-border/70"
                }`}
              >
                {value === "all" ? (
                  <LayoutGrid className="h-5 w-5" />
                ) : value === "favourites" ? (
                  <Heart className={`h-5 w-5 ${active ? "fill-accent stroke-background" : ""}`} />
                ) : sample?.thumbSrc ? (
                  <img
                    src={sample.thumbSrc}
                    alt=""
                    className={`h-full w-full object-cover transition-opacity ${active ? "opacity-90" : ""}`}
                  />
                ) : (
                  <Shirt className="h-5 w-5" />
                )}
              </span>
              <span
                className={`text-[11px] font-medium capitalize ${active ? "text-foreground" : "text-muted-foreground"}`}
              >
                {pretty(value)}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className={`p-1.5 ${softCard}`}>
              <Skeleton className="aspect-[3/4] rounded-[1.15rem]" />
              <Skeleton className="mx-1.5 mt-3 h-3 w-2/3 rounded-full" />
              <Skeleton className="mx-1.5 mb-2 mt-2 h-3 w-1/2 rounded-full" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card px-5 py-16 text-center sm:px-8 sm:py-24">
          <p className="display text-display-sm">Nothing here yet.</p>
          <p className="copy mt-3 text-muted-foreground">Add your first piece to get started.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {visible.map((garment) => {
            const shade = garment.colour ? parseShade(garment.colour) : null;
            const pending = isPendingId(garment.id);
            const edit = () => {
              setEditing(garment);
              setDialogOpen(true);
            };
            return (
              <article
                key={garment.id}
                aria-busy={pending || undefined}
                className={`group relative flex flex-col p-1.5 ${softCard}`}
              >
                {/* Shown instantly from the local photo; actions unlock once it's saved. */}
                {pending ? (
                  <div className="absolute inset-0 z-10 flex items-end rounded-2xl bg-background/40 p-3">
                    <span className="micro animate-pulse rounded-full bg-background px-3 py-1.5">
                      Saving…
                    </span>
                  </div>
                ) : null}
                <div className="relative">
                  <button
                    type="button"
                    onClick={edit}
                    aria-label={`Edit ${garment.name}`}
                    className="block aspect-[3/4] w-full overflow-hidden rounded-[1.15rem] bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    <SmartImage
                      src={garment.thumbSrc}
                      alt={garment.name}
                      imgClassName="transition-transform duration-700 group-hover:scale-105"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptic();
                      favourite.mutate(garment.id);
                    }}
                    aria-label={
                      garment.is_favourite ? "Remove from favourites" : "Add to favourites"
                    }
                    aria-pressed={garment.is_favourite}
                    className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-background/70 text-foreground backdrop-blur transition-transform active:scale-90"
                  >
                    <Heart
                      className={`h-4 w-4 ${garment.is_favourite ? "fill-accent stroke-foreground" : ""}`}
                    />
                  </button>
                </div>

                <div className="flex items-center gap-2 px-1.5 pb-1 pt-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="copy-sm truncate font-medium">{garment.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
                      {shade?.hex ? (
                        <span
                          role="img"
                          aria-label={shade.name}
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-border"
                          style={{ background: shade.hex }}
                        />
                      ) : null}
                      <span className="text-micro-sm truncate font-[family-name:var(--font-ui)] font-medium uppercase">
                        {[garment.brand, pretty(garment.category)].filter(Boolean).join(" · ")}
                      </span>
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`More for ${garment.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-secondary transition-colors hover:bg-sand"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="micro" onSelect={edit}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="micro text-destructive focus:text-destructive"
                          onSelect={() =>
                            deleteWithUndo(
                              queryClient,
                              wardrobeQuery.queryKey,
                              (old: WardrobeData) => withoutGarment(old, garment.id),
                              "Piece deleted",
                              () => destroy.mutate(garment.id),
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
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
