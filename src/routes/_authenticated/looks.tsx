import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Link2, Link2Off, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ShareDialog } from "@/components/atelier/share-dialog";
import { IconAction } from "@/components/atelier/icon-action";
import { PagedRail } from "@/components/atelier/paged-rail";
import { ParallaxMedia } from "@/components/atelier/parallax-media";
import { SmartImage } from "@/components/atelier/smart-image";
import { deleteWithUndo, isPendingId, optimistic, pretty, tryOnJobsQuery, wardrobeQuery, type WardrobeData } from "@/lib/queries";
import {
  addOutfit,
  processTryOn,
  queueTryOn,
  removeOutfit,
  shareLook,
  rateSavedLook,
} from "@/lib/wardrobe.functions";
import type { ComboFeedback } from "@/lib/combo-feedback.server";
import { shareLink } from "@/lib/share-link";

export const Route = createFileRoute("/_authenticated/looks")({
  // Archived for now: hardly used. Old links land on Home; shared look pages
  // (/look/<slug>) are separate and keep working.
  beforeLoad: () => {
    throw redirect({ to: "/studio" });
  },
  // Starts this page's data as soon as its nav link is hovered or touched
  // (router defaultPreload: "intent"). Not awaited: the page opens at once
  // with its own loading states instead of waiting on the old page.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(wardrobeQuery);
    void context.queryClient.prefetchQuery(tryOnJobsQuery);
  },
  validateSearch: (search: Record<string, unknown>) => ({
    pieces: typeof search['pieces'] === "string" ? search['pieces'] : undefined,
    name: typeof search['name'] === "string" ? search['name'] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Looks · Drapr" },
      {
        name: "description",
        content:
          "Compose outfits from the pieces in your digital wardrobe and keep every look saved for later.",
      },
      { property: "og:title", content: "Looks · Drapr" },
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

  const garments = (data?.garments ?? []).filter((garment) => !isPendingId(garment.id));
  const outfits = data?.outfits ?? [];
  const primaryPhoto =
    data?.bodyPhotos?.find((photo) => photo.is_primary) ?? data?.bodyPhotos?.[0] ?? null;
  const bodyShot = primaryPhoto?.imageSrc ?? null;
  const [renderingId, setRenderingId] = useState<string | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["wardrobe"] });

  /** Scores a saved look from its pieces against the client's colouring; stored on the look. */
  const rateLook = useMutation({
    mutationFn: (id: string) => rateSavedLook({ data: { id } }),
    onSuccess: ({ id, ...rating }) => {
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old
          ? {
              ...old,
              outfits: old.outfits.map((outfit) =>
                outfit.id === id ? { ...outfit, ai_rating: rating as never } : outfit,
              ),
            }
          : old,
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });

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
    ...optimistic(queryClient, wardrobeQuery.queryKey, (old: WardrobeData, id: string) => ({
      ...old,
      outfits: old.outfits.filter((outfit) => outfit.id !== id),
    })),
  });

  // Outfit-level try-on: every piece in the look goes into one render.
  const renderLook = useMutation({
    mutationFn: async (outfit: { id: string; pieces: { id: string }[] }) => {
      if (!primaryPhoto) throw new Error("Add a body photo first");
      if (outfit.pieces.length === 0) throw new Error("This look has no pieces yet");
      const job = await queueTryOn({
        data: {
          bodyPhotoId: primaryPhoto.id,
          garmentIds: outfit.pieces.slice(0, 8).map((piece) => piece.id),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });
      return processTryOn({ data: { jobId: job.id } });
    },
    onMutate: (outfit: { id: string; pieces: { id: string }[] }) => setRenderingId(outfit.id),
    onSettled: () => {
      setRenderingId(null);
      void queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });
    },
    onSuccess: () => toast.success("Look draped"),
    onError: (error: Error) => toast.error(error.message),
  });

  const share = useMutation({
    mutationFn: (input: {
      id: string;
      shared: boolean;
      name?: string;
      heroJobId?: string | null;
      showOwner?: boolean;
    }) =>
      shareLook({
        data: {
          id: input.id,
          shared: input.shared,
          heroJobId: input.heroJobId ?? null,
          showOwner: input.showOwner ?? false,
        },
      }),
    onSuccess: async (result, input) => {
      void invalidate();
      if (!result.shared || !result.slug) {
        toast.success("Sharing's off. That link won't work anymore.");
        return;
      }
      await shareLink(result.slug, input.name ?? "My look");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function toggle(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-8 sm:py-8">
      <div className="border-b border-border pb-6">
        <h1 className="display text-display-lg">Looks</h1>
      </div>

      <section className="grid grid-cols-1 gap-8 border-b border-border py-8 sm:gap-10 sm:py-10 lg:grid-cols-[340px_minmax(0,1fr)]">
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
            placeholder="Notes (where you'd wear it)"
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
                  <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
                </div>
                <p className="copy-sm mt-2 truncate">{garment.name}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="py-10">
        {isPending ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-[420px] rounded-none" />
            ))}
          </div>
        ) : outfits.length === 0 ? (
          <p className="copy text-muted-foreground">No looks yet.</p>
        ) : (
          <PagedRail
            items={outfits}
            rows={1}
            mobileCols={1}
            desktopCols={3}
            keyFor={(outfit) => outfit.id}
            gridClassName="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3"
            renderItem={(outfit) => {
              const pieces = outfit.pieces;
              const lookKey = pieces
                .map((piece) => piece.id)
                .slice()
                .sort()
                .join("+");
              // Prefer a render of this exact look; fall back to any render
              // that used one of its pieces.
              const exact = jobs?.find(
                (job) =>
                  job.status === "succeeded" &&
                  job.resultSrc &&
                  (job.garment_ids ?? []).slice().sort().join("+") === lookKey,
              );
              const rendered =
                (exact ??
                  jobs?.find(
                    (job) =>
                      job.status === "succeeded" &&
                      job.resultSrc &&
                      pieces.some((piece) => piece.id === job.garment_id),
                  ))?.resultThumb ?? null;
              const anchor = rendered ?? bodyShot;
              const busy = renderingId === outfit.id;
              return (
                <article key={outfit.id} className="border border-border bg-background">
                  {/* Bento: the rendered fit anchors the centre, garments drape alongside. */}
                  <div className="flex gap-px bg-border">
                    <div className="relative aspect-[3/4] w-2/3 shrink-0 overflow-hidden bg-secondary">
                      <ParallaxMedia className="h-full w-full" strength={10}>
                        <SmartImage src={anchor} alt={outfit.name} fallback="Not draped yet" />
                      </ParallaxMedia>
                      {busy ? (
                        <div
                          role="status"
                          className="absolute inset-0 flex items-end bg-background/70 p-4 backdrop-blur-[2px]"
                        >
                          <p className="micro animate-pulse">Draping the full look…</p>
                        </div>
                      ) : null}
                    </div>
                    {/* Garment column grows with the number of pieces instead of
                        leaving dead grey space under a fixed 4-row stack. */}
                    <div className="grid w-1/3 auto-rows-fr gap-px overflow-hidden bg-border">
                      {pieces.length === 0 ? (
                        <div className="bg-secondary" />
                      ) : (
                        pieces.map((piece) => (
                          <div key={piece.id} className="overflow-hidden bg-secondary">
                            <SmartImage
                              src={piece.thumbSrc}
                              alt={piece.name}
                              fallback={piece.name}
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <h3 className="display truncate text-display-xs">{outfit.name}</h3>
                        {outfit.share_slug ? (
                          <span className="micro shrink-0 border border-border px-1.5 py-0.5 text-muted-foreground">
                            Shared
                          </span>
                        ) : null}
                      </div>
                      <p className="micro mt-2 text-muted-foreground">
                        {outfit.pieces.length} pieces ·{" "}
                        {outfit.pieces.map((piece) => pretty(piece.category)).join(", ") || "empty"}
                      </p>
                      {outfit.notes ? (
                        <p className="copy-sm mt-2 line-clamp-2 text-muted-foreground">
                          {outfit.notes}
                        </p>
                      ) : null}
                      {(() => {
                        const rating = outfit.ai_rating as ComboFeedback | null;
                        if (rating?.score) {
                          return (
                            <div className="mt-2" title={[...rating.works, ...rating.clashes].join("\n")}>
                              <p className="micro">Rating · {rating.score}/10</p>
                              {rating.verdict ? (
                                <p className="copy-sm mt-1 line-clamp-2 text-muted-foreground">
                                  {rating.verdict}
                                </p>
                              ) : null}
                            </div>
                          );
                        }
                        if (outfit.pieces.length < 2) return null;
                        const pending = rateLook.isPending && rateLook.variables === outfit.id;
                        return (
                          <button
                            type="button"
                            onClick={() => rateLook.mutate(outfit.id)}
                            disabled={pending}
                            className="micro mt-2 underline underline-offset-4 disabled:no-underline disabled:opacity-60"
                          >
                            {pending ? "Rating…" : "Rate this look"}
                          </button>
                        );
                      })()}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <ShareDialog
                        renderAvailable={Boolean(exact)}
                        initial={{
                          includeRender: Boolean(outfit.hero_job_id),
                          showOwner: outfit.show_owner,
                        }}
                        onShare={(choice) =>
                          share.mutate({
                            id: outfit.id,
                            shared: true,
                            name: outfit.name,
                            heroJobId: choice.includeRender ? (exact?.id ?? null) : null,
                            showOwner: choice.showOwner,
                          })
                        }
                      >
                        {(ask) => (
                          <IconAction
                            tip={outfit.share_slug ? "Share the link again" : "Share this look"}
                            disabled={share.isPending}
                            onClick={ask}
                            className="text-muted-foreground hover:border-foreground hover:text-foreground"
                          >
                            <Link2 className="h-4 w-4" />
                          </IconAction>
                        )}
                      </ShareDialog>
                      {outfit.share_slug ? (
                        <IconAction
                          tip="Stop sharing"
                          disabled={share.isPending}
                          onClick={() => share.mutate({ id: outfit.id, shared: false })}
                          className="text-muted-foreground hover:border-foreground hover:text-foreground"
                        >
                          <Link2Off className="h-4 w-4" />
                        </IconAction>
                      ) : null}
                      <IconAction
                        tip={exact ? "Drape this look again" : "Drape this whole look"}
                        disabled={busy || renderLook.isPending || !primaryPhoto}
                        onClick={() => renderLook.mutate(outfit)}
                        className="text-muted-foreground hover:border-foreground hover:text-foreground"
                      >
                        <Sparkles className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} />
                      </IconAction>
                      <IconAction
                        tip="Delete look"
                        onClick={() =>
                          deleteWithUndo(
                            queryClient,
                            wardrobeQuery.queryKey,
                            (old: WardrobeData) => ({
                              ...old,
                              outfits: old.outfits.filter((item) => item.id !== outfit.id),
                            }),
                            "Look deleted",
                            () => destroy.mutate(outfit.id),
                          )
                        }
                        className="text-muted-foreground hover:border-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconAction>
                    </div>
                  </div>
                </article>
              );
            }}
          />
        )}
      </section>
    </div>
  );
}
