import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  MessageCircle,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { FitDetails } from "@/components/atelier/fit-details";
import { GarmentBento, GarmentRail } from "@/components/atelier/garment-rails";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ShareDialog } from "@/components/atelier/share-dialog";
import { haptic } from "@/lib/haptics";
import { IconAction } from "@/components/atelier/icon-action";
import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { isPendingId, optimistic, pretty, refreshColouringInBackground, stylistChatsQuery, tryOnJobsQuery, wardrobeQuery, type StylistChatsData, type TryOnJobsData, type WardrobeData } from "@/lib/queries";
import { useFittingRoomSelection } from "@/lib/preferences";
import { downloadResult, formatMoney } from "@/lib/tryon-format";
import { shareLink } from "@/lib/share-link";
import type { Garment, TryOnJob } from "@/lib/wardrobe.server";
import {
  addBodyShot,
  addOutfit,
  askAboutTryOn,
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

/** Stable empty list, so effects keyed on `garments` don't re-run every render while loading. */
const NO_GARMENTS: Garment[] = [];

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
      { title: "Fitting Room · Drapr" },
      {
        name: "description",
        content:
          "Drop any garment from your wardrobe onto your own photo and let the AI try-on engine drape the fit.",
      },
      { property: "og:title", content: "Fitting Room · Drapr" },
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
  // Pieces still uploading can't be draped yet; they join the rails once saved.
  const garments = useMemo(
    () => (wardrobe.data?.garments ?? NO_GARMENTS).filter((garment) => !isPendingId(garment.id)),
    [wardrobe.data?.garments],
  );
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
    // Its renders were deleted with it.
    onSuccess: () => {
      refreshColouringInBackground(queryClient);
      void queryClient.invalidateQueries({ queryKey: tryOnJobsQuery.queryKey });
    },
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
      haptic(result.status === "failed" ? [30, 60, 30] : [15, 40, 15]);
      // A failed own key is recorded server-side; refresh so the notice shows.
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      if (result.status === "failed") toast.error(result.error ?? "The try-on failed");
      else toast.success("Fit ready");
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
      toast.info("You've already draped this combination", {
        description: "It's showing on the stage. Press Drape again to make a new one.",
      });
      return;
    }
    setSheetOpen(true);
    haptic();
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
    haptic();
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

  /** Saves a render to the device; failures used to be silent, now they say so. */
  function saveImage(id: string) {
    void downloadResult(id).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Couldn't download this try-on"),
    );
  }

  /** Opens a new stylist chat that starts with this render, to ask about it or iterate on it. */
  const navigate = useNavigate();
  const askStylist = useMutation({
    mutationFn: (id: string) => askAboutTryOn({ data: { jobId: id } }),
    onSuccess: (chat) => {
      queryClient.setQueryData<StylistChatsData>(stylistChatsQuery.queryKey, (old) => [
        chat,
        ...(old ?? []),
      ]);
      void navigate({ to: "/stylist", search: { c: chat.id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function shareAction(job: TryOnJob) {
    const busy = shareJob.isPending && shareJob.variables?.id === job.id;
    return (
      <>
        <IconAction
          tip="Ask the stylist about this"
          disabled={askStylist.isPending}
          onClick={() => askStylist.mutate(job.id)}
        >
          <MessageCircle
            className={`h-3.5 w-3.5 ${askStylist.isPending && askStylist.variables === job.id ? "animate-pulse" : ""}`}
          />
        </IconAction>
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
      </>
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
                saveImage(existingRender.id)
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
            <p className="micro ml-auto text-muted-foreground">Already draped</p>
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

  const showStageBar = run.isPending || Boolean(existingRender) || selectedIds.length > 0;

  return (
    <div
      className={`mx-auto w-full max-w-[1600px] overflow-x-clip px-4 py-6 sm:px-8 sm:py-8 lg:pb-8 ${
        showStageBar ? "pb-20" : ""
      }`}
    >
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
              ? "Draping the fit…"
              : existingRender
                ? "Drape again"
                : "Drape it"}
          </button>
          {existingRender ? (
            <p className="micro mt-3 text-muted-foreground">
              This combination is already draped. Draping again uses another try-on.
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
          <div>
            <h2 className="display text-display-sm">Outfits</h2>
            <p className="micro mt-2 text-muted-foreground">
              Unsaved try-ons are deleted after 30 days. Save the ones you want to keep.
            </p>
          </div>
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
          <p className="copy py-10 text-muted-foreground">No fits draped yet.</p>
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
                {/* One row on phones: Save shrinks to fit, and Download lives in the
                    full-size view there. */}
                <div className="mt-3 flex items-center gap-1 sm:gap-2">
                  {/* One save action: saves the fit and, first time, files it as a look too. */}
                  <button
                    type="button"
                    onClick={() => saveJob(job)}
                    disabled={toggleSaved.isPending}
                    className={`micro min-w-0 flex-1 truncate border px-1 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      job.is_saved
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-secondary"
                    }`}
                  >
                    {job.is_saved ? "Saved" : "Save"}
                  </button>
                  {job.status === "succeeded" && job.resultSrc ? (
                    <span className="hidden sm:inline-flex">
                      <IconAction
                        tip="Download"
                        onClick={() =>
                          saveImage(job.id)
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                      </IconAction>
                    </span>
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

      {/* Mobile: one slim bar above the tab bar - only once there is something
          to run or show - with Run built in, so the outfit never needs a scroll
          back up. Tapping the left side opens the stage. */}
      {showStageBar ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 backdrop-blur md:bottom-0 lg:hidden">
          <div className="flex items-center gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setSheetOpen((open) => !open)}
              aria-expanded={sheetOpen}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-border bg-secondary">
                {existingRender?.resultSrc && !run.isPending ? (
                  <SmartImage src={existingRender.resultThumb} alt="" fallback="" />
                ) : (
                  <Sparkles className="h-4 w-4 text-muted-foreground" />
                )}
              </span>
              <span className="micro min-w-0 flex-1 truncate">
                {run.isPending
                  ? "Draping the fit…"
                  : existingRender
                    ? "Your fit"
                    : `${selectedIds.length} ${selectedIds.length === 1 ? "piece" : "pieces"} picked`}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${sheetOpen ? "" : "rotate-180"}`}
              />
            </button>
            {!run.isPending && selectedIds.length ? (
              <button
                type="button"
                onClick={handleRun}
                disabled={!activePhoto}
                className="micro inline-flex shrink-0 items-center gap-1.5 bg-foreground px-4 py-2.5 text-background disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {existingRender ? "Again" : "Drape"}
              </button>
            ) : null}
          </div>
          {sheetOpen ? (
            <div className="max-h-[70vh] overflow-y-auto border-t border-border px-4 pb-6 pt-4">
              {stage()}
            </div>
          ) : null}
        </div>
      ) : null}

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
                    <ConfirmDelete title="Delete this photo?" description="Every try-on made from this photo is deleted with it. This can't be undone." onConfirm={() => dropPhoto.mutate(photo.id)}>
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
                      saveImage(previewJob.id)
                    }
                    className="micro inline-flex items-center justify-center gap-2 border border-border px-4 py-2 transition-colors hover:bg-secondary"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                  <button
                    onClick={() => askStylist.mutate(previewJob.id)}
                    disabled={askStylist.isPending}
                    className="micro inline-flex items-center justify-center gap-2 border border-border px-4 py-2 transition-colors hover:bg-secondary disabled:opacity-40"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {askStylist.isPending ? "Opening…" : "Ask the stylist"}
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
              <FitDetails
                job={previewJob}
                rating={rateJob.isPending && rateJob.variables === previewJob.id}
                onRate={() => rateJob.mutate(previewJob.id)}
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
