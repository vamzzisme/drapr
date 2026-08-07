import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { IconAction } from "@/components/atelier/icon-action";
import { ParallaxMedia } from "@/components/atelier/parallax-media";
import { pretty, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";
import { addOutfit, removeOutfit } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/looks")({
  validateSearch: (search: Record<string, unknown>) => ({
    pieces: typeof search['pieces'] === "string" ? search['pieces'] : undefined,
    name: typeof search['name'] === "string" ? search['name'] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Looks — Drapr" },
      {
        name: "description",
        content:
          "Compose outfits from the pieces in your digital wardrobe and keep every look saved for later.",
      },
      { property: "og:title", content: "Looks — Drapr" },
      {
        property: "og:description",
        content: "Outfit composer for your digital wardrobe.",
      },
    ],
  }),
  component: LooksPage,
});

function LooksPage() {
  const search = Route.useSearch();
  const { data, isPending } = useQuery(wardrobeQuery);
  const { data: jobs } = useQuery(tryOnJobsQuery);
  const queryClient = useQueryClient();
  const [name, setName] = useState(search.name ?? "");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>(
    search.pieces ? search.pieces.split(",").filter(Boolean) : [],
  );

  const garments = data?.garments ?? [];
  const outfits = data?.outfits ?? [];
  const bodyShot =
    data?.bodyPhotos?.find((photo) => photo.is_primary)?.imageSrc ??
    data?.bodyPhotos?.[0]?.imageSrc ??
    null;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["wardrobe"] });

  const create = useMutation({
    mutationFn: () => addOutfit({ data: { name, notes: notes || null, garmentIds: picked } }),
    onSuccess: () => {
      setName("");
      setNotes("");
      setPicked([]);
      void invalidate();
      toast.success("Look saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const destroy = useMutation({
    mutationFn: (id: string) => removeOutfit({ data: { id } }),
    onSuccess: () => {
      void invalidate();
      toast.success("Look removed");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function toggle(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-8 sm:py-12">
      <div className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">{outfits.length} looks composed</p>
        <h1 className="display mt-3 text-display-lg">Looks</h1>
      </div>

      <section className="grid gap-8 border-b border-border py-8 sm:gap-10 sm:py-10 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <h2 className="micro">Compose a new look</h2>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Sunday gallery walk"
          />
          <Textarea
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notes — where you'd wear it"
          />
          <p className="micro text-muted-foreground">{picked.length} pieces selected</p>
          <button
            onClick={() => create.mutate()}
            disabled={!name.trim() || picked.length === 0 || create.isPending}
            className="micro w-full bg-foreground py-4 text-background ink-fill ink-fill-invert disabled:opacity-40"
          >
            {create.isPending ? "Saving…" : "Save look"}
          </button>
        </div>

        {isPending ? (
          <div className="grid grid-cols-3 gap-px self-start sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[3/4] rounded-none" />
            ))}
          </div>
        ) : garments.length === 0 ? (
          <p className="copy text-muted-foreground">Add pieces to your wardrobe first.</p>
        ) : (
          <div className="grid grid-cols-3 self-start sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
            {garments.map((garment) => (
              <button
                key={garment.id}
                onClick={() => toggle(garment.id)}
                className="-ml-px -mt-px border border-border bg-background p-2 text-left hover:bg-secondary"
              >
                <div
                  className={`aspect-[3/4] overflow-hidden border-2 bg-secondary ${
                    picked.includes(garment.id) ? "border-accent" : "border-transparent"
                  }`}
                >
                  {garment.imageSrc ? (
                    <img
                      src={garment.imageSrc}
                      alt={garment.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <p className="copy-sm mt-2 truncate">{garment.name}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="py-10">
        {isPending ? (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-[420px] rounded-none" />
            ))}
          </div>
        ) : outfits.length === 0 ? (
          <p className="copy text-muted-foreground">No looks yet.</p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {outfits.map((outfit) => {
              const pieces = outfit.pieces;
              // Prefer a rendered try-on of one of this look's pieces as the anchor image.
              const rendered =
                jobs?.find(
                  (job) =>
                    job.status === "succeeded" &&
                    job.resultSrc &&
                    pieces.some((piece) => piece.id === job.garment_id),
                )?.resultSrc ?? null;
              const anchor = rendered ?? bodyShot;
              return (
                <article key={outfit.id} className="border border-border bg-background">
                  {/* Bento: the rendered fit anchors the centre, garments drape alongside. */}
                  <div className="flex gap-px bg-border">
                    <div className="aspect-[3/4] w-2/3 shrink-0 overflow-hidden bg-secondary">
                      {anchor ? (
                        <ParallaxMedia className="h-full w-full" strength={10}>
                          <img
                            src={anchor}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </ParallaxMedia>
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <span className="micro text-muted-foreground">No render yet</span>
                        </div>
                      )}
                    </div>
                    {/* Garment column grows with the number of pieces instead of
                        leaving dead grey space under a fixed 4-row stack. */}
                    <div className="grid w-1/3 auto-rows-fr gap-px overflow-hidden bg-border">
                      {pieces.length === 0 ? (
                        <div className="bg-secondary" />
                      ) : (
                        pieces.map((piece) => (
                          <div key={piece.id} className="overflow-hidden bg-secondary">
                            {piece.imageSrc ? (
                              <img
                                src={piece.imageSrc}
                                alt={piece.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center p-2">
                                <span className="micro truncate text-muted-foreground">
                                  {piece.name}
                                </span>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <h3 className="display truncate text-display-xs">{outfit.name}</h3>
                      <p className="micro mt-2 text-muted-foreground">
                        {outfit.pieces.length} pieces ·{" "}
                        {outfit.pieces.map((piece) => pretty(piece.category)).join(", ") || "empty"}
                      </p>
                      {outfit.notes ? (
                        <p className="copy-sm mt-2 line-clamp-2 text-muted-foreground">
                          {outfit.notes}
                        </p>
                      ) : null}
                    </div>
                    <IconAction
                      tip="Delete look"
                      onClick={() => destroy.mutate(outfit.id)}
                      className="shrink-0 text-muted-foreground hover:border-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconAction>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
