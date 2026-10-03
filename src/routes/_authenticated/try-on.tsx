import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Layers,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ShareDialog } from "@/components/atelier/share-dialog";
import { IconAction } from "@/components/atelier/icon-action";
import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  optimistic,
  pretty,
  refreshColouringInBackground,
  tryOnJobsQuery,
  wardrobeQuery,
  type TryOnJobsData,
  type WardrobeData,
} from "@/lib/queries";
import { useFittingRoomSelection } from "@/lib/preferences";
import { shareLink } from "@/lib/share-link";
import type { Garment, TryOnJob } from "@/lib/wardrobe.server";
import {
  addBodyShot,
  addOutfit,
  getComboFeedback,
  makeBodyShotPrimary,
  processTryOn,
  queueTryOn,
  rateTryOn,
  removeBodyShot,
  removeTryOn,
  saveTryOn,
  shareTryOn,
} from "@/lib/wardrobe.functions";

/** Downloads a rendered try-on. Works for both data URLs and signed storage URLs. */
async function downloadResult(src: string, name: string) {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "try-on";
  const response = await fetch(src);
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = `drapr-${safe}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

type RailGarment = { id: string; name: string; thumbSrc: string | null; category: string };

/** Prices only exist on link-imported pieces, so this is always optional UI. */
export function formatMoney(value: number, currency: string | null): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency ?? ""} ${Math.round(value)}`.trim();
  }
}

type RailProps = {
  title: string;
  hint?: string | undefined;
  empty: string;
  garments: RailGarment[];
  isSelected: (id: string) => boolean;
  onPick: (id: string) => void;
};

function GarmentTile({
  garment,
  selected,
  onPick,
  className = "",
}: {
  garment: RailGarment;
  selected: boolean;
  onPick: (id: string) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(garment.id)}
      aria-pressed={selected}
      className={`border border-border bg-background p-2 text-left transition-colors hover:bg-secondary ${
        selected ? "bg-secondary" : ""
      } ${className}`}
    >
      <div
        className={`aspect-[3/4] overflow-hidden border-2 bg-secondary ${
          selected ? "border-foreground" : "border-transparent"
        }`}
      >
        <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
      </div>
      <p className="copy-sm mt-2 truncate">{garment.name}</p>
    </button>
  );
}

function RailHeader({ title, hint }: { title: string; hint?: string | undefined }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="copy-sm uppercase tracking-[0.18em]">{title}</h3>
      {hint ? <p className="micro text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Horizontally scrollable single-select rail for a garment layer. */
function GarmentRail({ title, hint, empty, garments, isSelected, onPick }: RailProps) {
  return (
    <div>
      <RailHeader title={title} hint={hint} />
      {garments.length === 0 ? (
        <p className="copy-sm mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 w-full max-w-full overflow-hidden">
          <div className="flex w-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2">
          {garments.map((garment) => (
            <GarmentTile
              key={garment.id}
              garment={garment}
              selected={isSelected(garment.id)}
              onPick={onPick}
              className="w-36 shrink-0 snap-start xs:w-40 sm:w-44"
            />
          ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Multi-select bento grid, used for accessories. */
function GarmentBento({ title, hint, empty, garments, isSelected, onPick }: RailProps) {
  return (
    <div>
      <RailHeader title={title} hint={hint} />
      {garments.length === 0 ? (
        <p className="copy-sm mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 xs:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
          {garments.map((garment, index) => (
            <GarmentTile
              key={garment.id}
              garment={garment}
              selected={isSelected(garment.id)}
              onPick={onPick}
              className={index % 7 === 0 ? "sm:col-span-2 sm:row-span-2" : ""}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export const Route = createFileRoute("/_authenticated/try-on")({
  // Starts this page's data as soon as its nav link is hovered or touched
  // (router defaultPreload: "intent"). Not awaited: the page opens at once
  // with its own loading states instead of waiting on the old page.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(wardrobeQuery);
    void context.queryClient.prefetchQuery(tryOnJobsQuery);
  },
  validateSearch: (
    search: Record<string, unknown>,
  ): { pieces?: string | undefined } =>
    typeof search["pieces"] === "string" ? { pieces: search["pieces"] } : {},
  head: () => ({
    meta: [
      { title: "Fitting Room - Drapr" },
      {
        name: "description",
        content:
          "Drop any garment from your wardrobe onto your own photo and let the AI try-on engine render the fit.",
      },
      { property: "og:title", content: "Fitting Room - Drapr" },
      {
        property: "og:description",
        content: "Drape any piece from your wardrobe onto your own photo and see the fit before you wear it.",
      },
    ],
  }),
  component: TryOnPage,
});

/** Free spaces report the exact model they ran, so name it. */
function TryOnPage() {
  const queryClient = useQueryClient();
  const wardrobe = useQuery(wardrobeQuery);
  const jobs = useQuery({
    ...tryOnJobsQuery,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => job.status === "queued" || job.status === "running")
        ? 4000
        : false,
  });

  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  /** One top layer, one bottom layer, any number of accessories - kept between visits. */
  const [selection, setSelection] = useFittingRoomSelection();
  const { photoId: selectedPhoto, topId, bottomId, accessoryIds } = selection;
  const setSelectedPhoto = (photoId: string | null) => setSelection({ photoId });
  const [previewId, setPreviewId] = useState<string | null>(null);
  /** Set when the user has been warned this pair was already rendered. */
  const [confirmedPair, setConfirmedPair] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  /** Body-shot uploader lives in a dialog so it never eats the viewport. */
  const [photoOpen, setPhotoOpen] = useState(false);
  /** Mobile only: the result stage slides up over the picker. */
  const [sheetOpen, setSheetOpen] = useState(false);
  /** Outfits are paged so the grid never runs past two rows on a phone. */
  const [page, setPage] = useState(0);
  const isMobile = useIsMobile();
  const pageSize = isMobile ? 4 : 5;

  const bodyPhotos = wardrobe.data?.bodyPhotos ?? [];
  const previewJob = (jobs.data ?? []).find((job) => job.id === previewId) ?? null;
  const garments = wardrobe.data?.garments ?? [];
  const activePhoto = selectedPhoto ?? bodyPhotos.find((p) => p.is_primary)?.id ?? bodyPhotos[0]?.id ?? null;
  const activePhotoSrc = bodyPhotos.find((photo) => photo.id === activePhoto)?.imageSrc ?? null;
  const allJobs = jobs.data ?? [];
  const pageCount = Math.max(1, Math.ceil(allJobs.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pagedJobs = allJobs.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const topRail = garments.filter((garment) =>
    ["tops", "dresses", "outerwear"].includes(garment.category),
  );
  const bottomRail = garments.filter((garment) => garment.category === "bottoms");
  const accessoryRail = garments.filter(
    (garment) =>
      !["tops", "dresses", "outerwear", "bottoms"].includes(garment.category),
  );

  // A "Drape this" tap from the studio feed arrives as ?pieces=id,id - stage it once.
  const { pieces: stagedParam } = Route.useSearch();
  const stagedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!stagedParam || garments.length === 0 || stagedRef.current === stagedParam) return;
    stagedRef.current = stagedParam;
    const ids = stagedParam.split(",").filter(Boolean);
    const picked = ids
      .map((id: string) => garments.find((garment: Garment) => garment.id === id))
      .filter((garment: Garment | undefined): garment is Garment => Boolean(garment));
    if (picked.length === 0) return;
    setSelection({
      topId: picked.find((g: Garment) => ["tops", "dresses", "outerwear"].includes(g.category))?.id ?? null,
      bottomId: picked.find((g: Garment) => g.category === "bottoms")?.id ?? null,
      accessoryIds: picked
        .filter((g: Garment) => !["tops", "dresses", "outerwear", "bottoms"].includes(g.category))
        .map((g: Garment) => g.id),
    });
  }, [stagedParam, garments, setSelection]);

  const selectedIds = [topId, bottomId, ...accessoryIds].filter((id): id is string => !!id);
  const selectionKey = selectedIds.slice().sort().join("+");
  const pairKey = activePhoto && selectionKey ? `${activePhoto}::${selectionKey}` : null;
  const existingRender = (jobs.data ?? []).find((job) => {
    if (job.status !== "succeeded" || job.body_photo_id !== activePhoto) return false;
    const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
    return ids.slice().sort().join("+") === selectionKey;
  });

  // Live stylist feedback: waits for the picks to settle, then caches per combination.
  const [feedbackKey, setFeedbackKey] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setFeedbackKey(selectionKey), 1500);
    return () => clearTimeout(timer);
  }, [selectionKey]);
  const feedback = useQuery({
    queryKey: ["combo-feedback", feedbackKey],
    queryFn: () => getComboFeedback({ data: { garmentIds: feedbackKey.split("+") } }),
    enabled: feedbackKey.includes("+"),
    staleTime: Infinity,
    retry: false,
  });

  function toggleAccessory(id: string) {
    setSelection({
      accessoryIds: accessoryIds.includes(id)
        ? accessoryIds.filter((value) => value !== id)
        : [...accessoryIds, id],
    });
  }

  const invalidateWardrobe = () => queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
  const invalidateJobs = () => queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });

  const uploadPhoto = useMutation({
    mutationFn: (imageDataUrl: string) => addBodyShot({ data: { imageDataUrl, label: null } }),
    onSuccess: (photo) => {
      setPhotoDraft(null);
      setPhotoOpen(false);
      setSelectedPhoto(photo.id);
      void invalidateWardrobe();
      refreshColouringInBackground(queryClient);
      toast.success("Body shot saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const primary = useMutation({
    mutationFn: (id: string) => makeBodyShotPrimary({ data: { id } }),
    onSuccess: () => {
      void invalidateWardrobe();
      refreshColouringInBackground(queryClient);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const dropPhoto = useMutation({
    mutationFn: (id: string) => removeBodyShot({ data: { id } }),
    ...optimistic(queryClient, wardrobeQuery.queryKey, (old: WardrobeData, id: string) => ({
      ...old,
      bodyPhotos: old.bodyPhotos.filter((photo) => photo.id !== id),
    })),
    // Deleting the default shot promotes another one - its colouring may differ.
    onSuccess: () => refreshColouringInBackground(queryClient),
  });

  const run = useMutation({
    mutationFn: async () => {
      if (!activePhoto) throw new Error("Add a body photo first");
      if (selectedIds.length === 0) throw new Error("Pick at least one piece to try on");
      const job = await queueTryOn({
        data: { bodyPhotoId: activePhoto, garmentIds: selectedIds },
      });
      void invalidateJobs();
      return processTryOn({ data: { jobId: job.id } });
    },
    onSuccess: (result) => {
      void invalidateJobs();
      // A failed own key is recorded server-side; refresh so the notice shows.
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      if (result.status === "failed") toast.error(result.error ?? "The try-on failed");
      else toast.success("Fit rendered");
    },
    onError: (error: Error) => {
      void invalidateJobs();
      toast.error(error.message);
    },
  });

  /** Warns once before re-rendering a pair that already has a result. */
  function handleRun() {
    if (existingRender && confirmedPair !== pairKey) {
      setConfirmedPair(pairKey);
      setSheetOpen(true);
      toast.info("You've already rendered this combination", {
        description: "It's showing on the stage. Press Run try-on again to re-render.",
      });
      return;
    }
    setSheetOpen(true);
    run.mutate();
  }

  const dropJob = useMutation({
    mutationFn: (id: string) => removeTryOn({ data: { id } }),
    ...optimistic(queryClient, tryOnJobsQuery.queryKey, (old: TryOnJobsData, id: string) =>
      old.filter((job) => job.id !== id),
    ),
  });

  const toggleSaved = useMutation({
    mutationFn: (vars: { id: string; isSaved: boolean }) =>
      saveTryOn({ data: { id: vars.id, isSaved: vars.isSaved } }),
    onSuccess: (result) => {
      void invalidateJobs();
      toast.success(result.is_saved ? "Saved to your fits" : "Removed from saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  /** Scores older try-ons that were rendered before auto-rating existed. */
  const rateJob = useMutation({
    mutationFn: (id: string) => rateTryOn({ data: { id } }),
    onSuccess: (rated) => {
      queryClient.setQueryData(tryOnJobsQuery.queryKey, (old) =>
        old?.map((job) =>
          job.id === rated.id ? { ...job, noteScore: rated.score, noteOverall: rated.overall } : job,
        ),
      );
      void invalidateJobs();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveAsLook = useMutation({
    mutationFn: (vars: { garmentIds: string[]; name: string }) =>
      addOutfit({
        data: { name: vars.name, notes: "Saved from the fitting room", garmentIds: vars.garmentIds },
      }),
    onSuccess: () => {
      void invalidateWardrobe();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  /** One save action: saves the fit and, first time, files it as a look too. */
  function saveJob(job: TryOnJob) {
    const next = !job.is_saved;
    toggleSaved.mutate({ id: job.id, isSaved: next });
    const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
    if (next && ids.length) {
      saveAsLook.mutate({ garmentIds: ids, name: job.garmentName ?? "Fitting room look" });
    }
  }

  /** Shares a render through its look's public link - same page and preview card as Looks. */
  const shareJob = useMutation({
    mutationFn: (input: { id: string; includeRender: boolean; showOwner: boolean }) =>
      shareTryOn({ data: input }),
    onSuccess: async ({ slug, name }) => {
      void invalidateWardrobe();
      await shareLink(slug, name);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function shareAction(job: TryOnJob) {
    const busy = shareJob.isPending && shareJob.variables?.id === job.id;
    return (
      <ShareDialog
        title="Share this fit"
        renderAvailable
        initial={{ includeRender: true }}
        onShare={(choice) => shareJob.mutate({ id: job.id, ...choice })}
      >
        {(ask) => (
          <IconAction tip="Share a link" disabled={busy} onClick={ask}>
            <Share2 className={`h-3.5 w-3.5 ${busy ? "animate-pulse" : ""}`} />
          </IconAction>
        )}
      </ShareDialog>
    );
  }

  /** The live stage: the render for the current picks, in progress, or a prompt. */
  function stage() {
    if (run.isPending) {
      return (
        <div className="aspect-[3/4] w-full border border-border">
          <RestyleCanvas src={activePhotoSrc} label="Draping the garment" />
        </div>
      );
    }
    if (existingRender?.resultSrc) {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setPreviewId(existingRender.id)}
            aria-label="Open result full size"
            className="block aspect-[3/4] w-full overflow-hidden border border-border bg-secondary"
          >
            <SmartImage
              src={existingRender.resultSrc}
              alt="Try-on result"
              fallback="Result unavailable"
            />
          </button>
          <div className="flex items-center gap-2">
            <IconAction
              tip="Download"
              onClick={() =>
                void downloadResult(
                  existingRender.resultSrc!,
                  existingRender.garmentName ?? "drapr-try-on",
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
            </IconAction>
            {shareAction(existingRender)}
            <ConfirmDelete title="Delete this result?" onConfirm={() => dropJob.mutate(existingRender.id)}>
              {(ask) => (
                <IconAction tip="Delete result" onClick={ask}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconAction>
              )}
            </ConfirmDelete>
            <p className="micro ml-auto text-muted-foreground">Already rendered</p>
          </div>
        </div>
      );
    }
    return (
      <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 border border-dashed border-border bg-secondary/40 px-6 text-center">
        <Sparkles className="h-5 w-5 text-muted-foreground" />
        <p className="copy-sm text-muted-foreground">
          {activePhoto
            ? selectedIds.length
              ? "Run the try-on to see this fit here."
              : "Pick a piece from your wardrobe."
            : "Add a body shot to start draping."}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] overflow-x-clip px-4 py-6 pb-32 sm:px-8 sm:py-8 lg:pb-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-b border-border pb-6 sm:flex sm:flex-wrap sm:justify-between">
        <div className="min-w-0">
          <h1 className="display text-display-lg">Fitting Room</h1>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="micro inline-flex shrink-0 items-center justify-center gap-2 bg-foreground px-5 py-3.5 text-background ink-fill ink-fill-invert sm:px-6 sm:py-4"
        >
          <Plus className="h-4 w-4" /> Add piece
        </button>
      </div>

      <KeyIssueNotice className="mt-6" />

      <GarmentDialog open={addOpen} onOpenChange={setAddOpen} />

      <div className="grid gap-10 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0">
          {/* Body shot: a compact strip, so the uploader never eats the fold. */}
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {bodyPhotos.map((photo) => (
              <button
                key={photo.id}
                onClick={() => setSelectedPhoto(photo.id)}
                aria-pressed={activePhoto === photo.id}
                aria-label={photo.is_primary ? "Default body shot" : "Body shot"}
                className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 transition-colors ${
                  activePhoto === photo.id ? "border-foreground" : "border-transparent opacity-60"
                }`}
              >
                <SmartImage src={photo.thumbSrc} alt="" fallback="" loading="eager" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              aria-label="Add or manage body shots"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-dashed border-border transition-colors hover:bg-secondary"
            >
              <Plus className="h-4 w-4" />
            </button>
            <p className="micro ml-1 hidden text-muted-foreground sm:block">
              {bodyPhotos.length ? "Your body shots" : "Add a body shot to start"}
            </p>
          </div>

          <h2 className="micro mt-8 border-b border-border pb-3">The outfit</h2>

          {wardrobe.isPending ? (
            <div className="mt-5 grid grid-cols-2 gap-px xs:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="aspect-[3/4] rounded-none" />
              ))}
            </div>
          ) : garments.length === 0 ? (
            <p className="copy py-10 text-muted-foreground">
              Your wardrobe is empty. Add a piece first.
            </p>
          ) : (
            <div className="mt-5 space-y-8">
              <GarmentRail
                title="Top layer"
                garments={topRail}
                empty="No tops in your wardrobe yet."
                isSelected={(id) => topId === id}
                onPick={(id) => setSelection({ topId: topId === id ? null : id })}
              />
              <GarmentRail
                title="Bottom layer"
                garments={bottomRail}
                empty="No bottoms in your wardrobe yet."
                isSelected={(id) => bottomId === id}
                onPick={(id) => setSelection({ bottomId: bottomId === id ? null : id })}
              />
              <GarmentBento
                title="Accessories"
                hint="Pick as many as you like"
                garments={accessoryRail}
                empty="No accessories catalogued yet."
                isSelected={(id) => accessoryIds.includes(id)}
                onPick={toggleAccessory}
              />
            </div>
          )}

          {selectedIds.length ? (
            <p className="micro mt-6 text-muted-foreground">
              Draping {selectedIds.length} {selectedIds.length === 1 ? "piece" : "pieces"} together
            </p>
          ) : null}

          {selectedIds.length > 1 ? (
            <div className="mt-4 border border-border p-4" aria-live="polite">
              <p className="micro text-muted-foreground">Stylist check</p>
              {feedbackKey !== selectionKey || feedback.isFetching ? (
                <p className="copy-sm mt-2 text-muted-foreground">Reading the combination…</p>
              ) : feedback.isError ? (
                <p className="copy-sm mt-2 text-muted-foreground">{feedback.error.message}</p>
              ) : feedback.data ? (
                <div className="mt-2 space-y-2">
                  <p className="copy-sm">
                    <span className="font-medium">{feedback.data.score}/10</span> · {feedback.data.verdict}
                  </p>
                  {feedback.data.works.map((line) => (
                    <p key={line} className="copy-sm text-muted-foreground">✓ {line}</p>
                  ))}
                  {feedback.data.clashes.map((line) => (
                    <p key={line} className="copy-sm text-muted-foreground">✗ {line}</p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <button
            onClick={handleRun}
            disabled={run.isPending || !activePhoto || selectedIds.length === 0}
            className="micro mt-8 inline-flex w-full items-center justify-center gap-2 bg-foreground px-8 py-4 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
          >
            <Sparkles className="h-4 w-4" />
            {run.isPending
              ? "Rendering the fit…"
              : existingRender
                ? "Re-run try-on"
                : "Run try-on"}
          </button>
          {existingRender ? (
            <p className="micro mt-3 text-muted-foreground">
              This combination is already rendered. Re-running costs another render.
            </p>
          ) : null}
        </section>

        {/* Desktop: the result stage tracks the page so results never need scrolling to. */}
        <aside className="hidden lg:block">
          <div className="sticky top-28">
            <h2 className="micro border-b border-border pb-3">The stage</h2>
            <div className="mt-5">{stage()}</div>
          </div>
        </aside>
      </div>

      <section className="border-t border-border pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="display text-display-sm">Outfits</h2>
          {pageCount > 1 ? (
            <div className="flex items-center gap-3">
              <span className="micro text-muted-foreground">
                {safePage + 1} / {pageCount}
              </span>
              <IconAction
                tip="Previous"
                onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </IconAction>
              <IconAction tip="Next" onClick={() => setPage((p) => (p + 1) % pageCount)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </IconAction>
            </div>
          ) : null}
        </div>
        {jobs.isPending ? (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: pageSize }).map((_, index) => (
              <div key={index} className="-ml-px -mt-px border border-border p-2 sm:p-3">
                <Skeleton className="aspect-[3/4] rounded-none" />
                <Skeleton className="mt-3 h-3 w-2/3 rounded-none" />
                <Skeleton className="mt-2 h-3 w-1/3 rounded-none" />
              </div>
            ))}
          </div>
        ) : jobs.error ? (
          <p className="copy py-10 text-destructive">{(jobs.error as Error).message}</p>
        ) : (jobs.data ?? []).length === 0 ? (
          <p className="copy py-10 text-muted-foreground">No fits rendered yet.</p>
        ) : (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pagedJobs.map((job) => (
              <article
                key={job.id}
                className="group -ml-px -mt-px border border-border bg-background p-2 sm:p-3"
              >
                <div className="flex aspect-[3/4] items-center justify-center overflow-hidden bg-secondary">
                  {job.status === "succeeded" && job.resultSrc ? (
                    <button
                      type="button"
                      onClick={() => setPreviewId(job.id)}
                      aria-label="Open result"
                      className="h-full w-full"
                    >
                      <SmartImage
                        src={job.resultThumb}
                        alt="Try-on result"
                        fallback="Result unavailable"
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </button>
                  ) : job.status === "failed" ? (
                    <span className="micro px-3 text-center text-destructive">Failed</span>
                  ) : (
                    <RestyleCanvas label={pretty(job.status)} />
                  )}
                </div>
                <p className="copy-sm mt-3 truncate">{job.garmentName ?? "Removed piece"}</p>
                {job.status !== "succeeded" ? (
                  <p className="micro mt-1 truncate text-muted-foreground">
                    {pretty(job.status)}
                  </p>
                ) : null}
                {job.pieces.length ? (
                  <p className="micro mt-1 truncate text-muted-foreground">
                    {job.pieces.length} {job.pieces.length === 1 ? "piece" : "pieces"}
                    {(() => {
                      const priced = job.pieces.filter((piece) => piece.price);
                      if (!priced.length) return "";
                      const total = priced.reduce((sum, piece) => sum + (piece.price ?? 0), 0);
                      return ` · from ${formatMoney(total, priced[0]!.currency)}`;
                    })()}
                  </p>
                ) : null}
                {job.status === "succeeded" && job.noteScore ? (
                  <p className="micro mt-1 text-muted-foreground">Rating · {job.noteScore}/10</p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {/* One save action: saves the fit and, first time, files it as a look too. */}
                  <button
                    type="button"
                    onClick={() => saveJob(job)}
                    disabled={toggleSaved.isPending}
                    className={`micro inline-flex flex-1 items-center justify-center gap-1.5 border py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      job.is_saved
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-secondary"
                    }`}
                  >
                    {job.is_saved ? (
                      <Bookmark className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Layers className="h-3.5 w-3.5" />
                    )}
                    {job.is_saved ? "Saved" : "Save"}
                  </button>
                  {job.status === "succeeded" && job.resultSrc ? (
                    <IconAction
                      tip="Download"
                      onClick={() =>
                        void downloadResult(job.resultSrc!, job.garmentName ?? "drapr-try-on")
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                    </IconAction>
                  ) : null}
                  {job.status === "succeeded" && job.resultSrc ? shareAction(job) : null}
                  <ConfirmDelete title="Delete this result?" onConfirm={() => dropJob.mutate(job.id)}>
                    {(ask) => (
                      <IconAction tip="Delete result" onClick={ask}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconAction>
                    )}
                  </ConfirmDelete>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Mobile: the stage lives in a sticky sheet that peeks above the fold. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background md:bottom-0 lg:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen((open) => !open)}
          aria-expanded={sheetOpen}
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden border border-border bg-secondary">
            {existingRender?.resultSrc && !run.isPending ? (
              <SmartImage src={existingRender.resultThumb} alt="" fallback="" />
            ) : (
              <Sparkles className="h-4 w-4 text-muted-foreground" />
            )}
          </span>
          <span className="micro min-w-0 flex-1 truncate">
            {run.isPending ? "Rendering the fit…" : existingRender ? "Your fit" : "The stage"}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${sheetOpen ? "" : "rotate-180"}`}
          />
        </button>
        {sheetOpen ? (
          <div className="max-h-[70vh] overflow-y-auto border-t border-border px-4 pb-6 pt-4">
            {stage()}
          </div>
        ) : null}
      </div>

      {/* Body shots: upload and manage, kept out of the main flow. */}
      <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
        <DialogContent className="max-w-lg rounded-none border-border">
          <DialogTitle className="micro">Your body shots</DialogTitle>
          <ImageField value={photoDraft} onChange={setPhotoDraft} label="Upload a full-body photo" />
          {photoDraft ? (
            <button
              onClick={() => uploadPhoto.mutate(photoDraft)}
              disabled={uploadPhoto.isPending}
              className="micro w-full bg-foreground py-3 text-background disabled:opacity-40"
            >
              {uploadPhoto.isPending ? "Saving…" : "Save body shot"}
            </button>
          ) : null}
          {bodyPhotos.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {bodyPhotos.map((photo) => (
                <div key={photo.id} className="group relative">
                  <button
                    onClick={() => setSelectedPhoto(photo.id)}
                    className={`block aspect-[3/4] w-full overflow-hidden border-2 ${
                      activePhoto === photo.id ? "border-foreground" : "border-transparent"
                    }`}
                  >
                    <SmartImage src={photo.thumbSrc} alt="Body shot" fallback="No photo" />
                  </button>
                  <div className="absolute right-1 top-1 flex gap-1">
                    <IconAction
                      tip={photo.is_primary ? "Default body shot" : "Make default"}
                      onClick={() => primary.mutate(photo.id)}
                      className="border-foreground bg-background p-1"
                    >
                      <Star
                        className={`h-3 w-3 ${photo.is_primary ? "fill-accent text-accent" : ""}`}
                      />
                    </IconAction>
                    <ConfirmDelete title="Delete this photo?" onConfirm={() => dropPhoto.mutate(photo.id)}>
                      {(ask) => (
                        <IconAction
                          tip="Delete photo"
                          onClick={ask}
                          className="border-foreground bg-background p-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </IconAction>
                      )}
                    </ConfirmDelete>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewJob)} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto rounded-none border-border p-3 sm:p-4">
          <DialogTitle className="micro">
            {previewJob?.garmentName ?? "Try-on result"}
          </DialogTitle>
          {previewJob?.resultSrc ? (
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-3">
                <img
                  src={previewJob.resultSrc}
                  alt={previewJob.garmentName ?? "Try-on result"}
                  className="max-h-[70vh] w-full object-contain"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      void downloadResult(
                        previewJob.resultSrc!,
                        previewJob.garmentName ?? "drapr-try-on",
                      )
                    }
                    className="micro inline-flex items-center justify-center gap-2 border border-border px-4 py-2 transition-colors hover:bg-secondary"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                  <ShareDialog
                    title="Share this fit"
                    renderAvailable
                    initial={{ includeRender: true }}
                    onShare={(choice) => shareJob.mutate({ id: previewJob.id, ...choice })}
                  >
                    {(ask) => (
                      <button
                        onClick={ask}
                        disabled={shareJob.isPending && shareJob.variables?.id === previewJob.id}
                        className="micro inline-flex items-center justify-center gap-2 border border-border px-4 py-2 transition-colors hover:bg-secondary disabled:opacity-40"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        {shareJob.isPending && shareJob.variables?.id === previewJob.id
                          ? "Sharing…"
                          : "Share"}
                      </button>
                    )}
                  </ShareDialog>
                  <button
                    onClick={() => saveJob(previewJob)}
                    disabled={toggleSaved.isPending}
                    className={`micro inline-flex items-center justify-center gap-2 border px-4 py-2 transition-colors disabled:opacity-40 ${
                      previewJob.is_saved
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-secondary"
                    }`}
                  >
                    {previewJob.is_saved ? (
                      <Bookmark className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Layers className="h-3.5 w-3.5" />
                    )}
                    {previewJob.is_saved ? "Saved" : "Save"}
                  </button>
                </div>
              </div>
              <div className="min-w-0 space-y-4">
                {previewJob.noteScore ? (
                  <p className="display text-display-sm leading-none">
                    {previewJob.noteScore}
                    <span className="text-muted-foreground">/10</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => rateJob.mutate(previewJob.id)}
                    disabled={rateJob.isPending && rateJob.variables === previewJob.id}
                    className="micro border border-foreground px-4 py-2 ink-fill disabled:opacity-40"
                  >
                    {rateJob.isPending && rateJob.variables === previewJob.id
                      ? "Rating…"
                      : "Rate this fit"}
                  </button>
                )}
                {previewJob.noteOverall ? (
                  <p className="copy-sm border-l-2 border-foreground pl-3">
                    {previewJob.noteOverall}
                  </p>
                ) : null}
                {previewJob.pieces.length ? (
                  <ul className="divide-y divide-border border-y border-border">
                    {previewJob.pieces.map((piece) => (
                      <li key={piece.id} className="flex gap-3 py-3">
                        <span className="h-16 w-12 shrink-0 overflow-hidden bg-secondary">
                          <SmartImage src={piece.imageSrc} alt="" fallback="" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="copy-sm truncate">{piece.name}</p>
                          <p className="micro mt-0.5 truncate text-muted-foreground">
                            {[piece.brand, piece.colour, pretty(piece.category)]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {piece.price ? (
                            <p className="micro mt-1">
                              {formatMoney(piece.price, piece.currency)}
                              {piece.retailer ? ` · ${piece.retailer}` : ""}
                              {piece.size ? ` · size ${piece.size}` : ""}
                            </p>
                          ) : (
                            <p className="micro mt-1 text-muted-foreground">In your wardrobe</p>
                          )}
                          {piece.sourceUrl ? (
                            <a
                              href={piece.sourceUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="micro mt-1 inline-flex items-center gap-1 underline underline-offset-4"
                            >
                              View product <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          {piece.note ? (
                            <p className="copy-sm mt-2 text-muted-foreground">{piece.note}</p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="micro text-muted-foreground">
                    The pieces used in this fit are no longer in your wardrobe.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
