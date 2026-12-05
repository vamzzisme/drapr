import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Layers,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { InfoTip } from "@/components/atelier/info-tip";
import { FitDetails } from "@/components/atelier/fit-details";
import { LayerPicker } from "@/components/atelier/garment-rails";
import { cardMedia, PageTop, primaryPill, softCard } from "@/components/atelier/page-top";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ShareDialog } from "@/components/atelier/share-dialog";
import { haptic } from "@/lib/haptics";
import { IconAction } from "@/components/atelier/icon-action";
import { BodyShotsDialog, ResultCard, Stage } from "@/components/atelier/try-on-parts";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { accountQuery, deleteWithUndo, isPendingId, optimistic, refreshColouringInBackground, settingsQuery, stylistChatsQuery, tryOnJobsQuery, wardrobeQuery, type StylistChatsData, type TryOnJobsData, type WardrobeData } from "@/lib/queries";
import { useFittingRoomSelection } from "@/lib/preferences";
import { downloadResult } from "@/lib/tryon-format";
import { shareLink } from "@/lib/share-link";
import type { Garment, TryOnJob } from "@/lib/wardrobe.server";
import {
  addBodyShot,
  addOutfit,
  askAboutTryOn,
  getEditPassInputs,
  finishTryOnJob,
  getFacePasteInputs,
  getGarmentForCutout,
  saveCutout,
  saveEditedTryOn,
  saveFacePastedTryOn,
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
  /** ?pieces=id,id stages pieces; ?view=results opens the Results tab. */
  validateSearch: (
    search: Record<string, unknown>,
  ): { pieces?: string | undefined; view?: "results" | undefined } => ({
    ...(typeof search["pieces"] === "string" ? { pieces: search["pieces"] } : {}),
    ...(search["view"] === "results" ? { view: "results" as const } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Try on · Drapr" },
      {
        name: "description",
        content:
          "Drop any garment from your wardrobe onto your own photo and let the AI try-on engine drape the fit.",
      },
      { property: "og:title", content: "Try on · Drapr" },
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
  const account = useQuery(accountQuery);
  /** Only for the auto-delete note on Results. */
  const settings = useQuery(settingsQuery);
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
  const { photoId: selectedPhoto, topId, bottomId, outerId, accessoryIds } = selection;
  const setSelectedPhoto = (photoId: string | null) => setSelection({ photoId });
  const [previewId, setPreviewId] = useState<string | null>(null);
  /** Set when the user has been warned this pair was already rendered. */
  const [confirmedPair, setConfirmedPair] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  /** Body-shot uploader lives in a dialog so it never eats the viewport. */
  const [photoOpen, setPhotoOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // An open photo switcher folds back when you tap anywhere else. The stage
  // renders twice (phone and desktop), so match any switcher, not one ref.
  useEffect(() => {
    if (!switcherOpen) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as Element | null)?.closest("[data-photo-switcher]")) setSwitcherOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [switcherOpen]);
  /** Phones: Drape scrolls back up to the stage so the animation is in view. */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const showStage = () => stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
  // The drape in progress stays hidden (stage and results) until every step has run,
  // so its face and layers never change after it shows up.
  const [finishingId, setFinishingId] = useState<string | null>(null);
  const allJobs = (jobs.data ?? []).filter((job) => job.id !== finishingId);
  const pageCount = Math.max(1, Math.ceil(allJobs.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pagedJobs = allJobs.slice(safePage * pageSize, safePage * pageSize + pageSize);

  // Pieces cut for the other side don't drape well on this wearer, so they're
  // left out of the rails (anything already picked stays visible).
  const dressesAs = account.data?.profile?.dressesAs ?? "any";
  const wearable = garments.filter(
    (garment) =>
      dressesAs === "any" ||
      garment.fit_for === "unisex" ||
      garment.fit_for === dressesAs ||
      selectedIds.includes(garment.id),
  );
  const topRail = wearable.filter((garment) => garment.category === "tops");
  /** A dress fills the top slot and covers the bottom too. */
  const dressRail = wearable.filter((garment) => garment.category === "dresses");
  const dressPicked = garments.find((garment) => garment.id === topId)?.category === "dresses";
  // An older saved pick may hold a dress and bottoms together; the dress wins.
  useEffect(() => {
    if (dressPicked && bottomId) setSelection({ bottomId: null });
  }, [dressPicked, bottomId, setSelection]);
  /** Jackets and coats layer over the top instead of replacing it. */
  const outerRail = wearable.filter((garment) => garment.category === "outerwear");
  const bottomRail = wearable.filter((garment) => garment.category === "bottoms");
  const accessoryRail = wearable.filter(
    (garment) =>
      !["tops", "dresses", "outerwear", "bottoms"].includes(garment.category),
  );

  // A "Drape this" tap from the studio feed arrives as ?pieces=id,id - stage it once.
  const { pieces: stagedParam, view } = Route.useSearch();
  const showResults = view === "results";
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
      topId: picked.find((g: Garment) => ["tops", "dresses"].includes(g.category))?.id ?? null,
      outerId: picked.find((g: Garment) => g.category === "outerwear")?.id ?? null,
      // A dress covers the legs, so staged bottoms are dropped when one is picked.
      bottomId: picked.some((g: Garment) => g.category === "dresses")
        ? null
        : (picked.find((g: Garment) => g.category === "bottoms")?.id ?? null),
      accessoryIds: picked
        .filter((g: Garment) => !["tops", "dresses", "outerwear", "bottoms"].includes(g.category))
        .map((g: Garment) => g.id),
    });
  }, [stagedParam, garments, setSelection]);

  const selectedIds = [topId, bottomId, outerId, ...accessoryIds].filter(
    (id): id is string => !!id,
  );
  const selectionKey = selectedIds.slice().sort().join("+");
  const pairKey = activePhoto && selectionKey ? `${activePhoto}::${selectionKey}` : null;
  const existingRender = allJobs.find((job) => {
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
    // One score only: once this outfit is draped, its rating (from the image) is the score.
    // Waits for the try-on list, so it never runs for an outfit that's already draped.
    enabled: feedbackKey.includes("+") && jobs.isSuccess && !existingRender,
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

  /**
   * The free engine drapes clothes only; the outer layer and accessories are
   * added here, in the browser, so each user spends their own free GPU quota.
   * A no-op when nothing was skipped.
   */
  const addPieces = useMutation({
    mutationFn: async (jobId: string) => {
      const { person, items } = await getEditPassInputs({ data: { jobId } });
      if (!person || items.length === 0) return null;
      const { runEditPass } = await import("@/lib/edit-pass");
      const outcome = await runEditPass(person, items);
      if (outcome.added.length) {
        await saveEditedTryOn({
          data: { jobId, imageDataUrl: outcome.image, addedIds: outcome.added },
        });
      }
      return outcome;
    },
    onSuccess: (outcome) => {
      void invalidateJobs();
      if (!outcome) return;
      if (outcome.quota) {
        toast.error("Couldn't add everything, the free editor is done for today", {
          description: "Your outfit is saved. Try adding the rest again tomorrow.",
        });
      } else if (outcome.failed.length) {
        toast.error("Some pieces couldn't be added. Try again from the result.");
      } else {
        toast.success("Outer layer and accessories added");
      }
    },
    onError: (error: Error) => {
      void invalidateJobs();
      toast.error(error.message);
    },
  });

  /**
   * Drapr Free redraws the face; this puts the wearer's real face back, in the
   * browser. Quietly does nothing when it can't line the faces up.
   */
  const keepFace = useMutation({
    mutationFn: async (jobId: string) => {
      const { person, render } = await getFacePasteInputs({ data: { jobId } });
      if (!person || !render) return false;
      const { pasteFace } = await import("@/lib/face-paste");
      const image = await pasteFace(person, render);
      if (!image) return false;
      await saveFacePastedTryOn({ data: { jobId, imageDataUrl: image } });
      return true;
    },
    onSettled: () => void invalidateJobs(),
    // The render is still good without it, so a failure here isn't the user's problem.
    onError: (error) => console.warn("[face-paste]", error),
  });

  // When the current drape began: the sheet can close and reopen mid-drape,
  // and the percentage should carry on rather than restart at 0.
  const [drapingSince, setDrapingSince] = useState<number | undefined>(undefined);

  const [cuttingOut, setCuttingOut] = useState(false);

  /**
   * Cuts each picked piece out of its photo (garment only, no model or
   * background) the first time it's draped, so the engine can't copy the
   * model's body or watch. Saved for next time; a piece it can't cut drapes as is.
   */
  async function cutOutPieces(ids: string[]) {
    const pending = ids.filter((id) => {
      const garment = garments.find((item) => item.id === id);
      return garment && !garment.cutout_key;
    });
    if (pending.length === 0) return;
    setCuttingOut(true);
    try {
      const { isolateGarment } = await import("@/lib/background-removal");
      for (const id of pending) {
        try {
          const source = await getGarmentForCutout({ data: { id } });
          if (!source) continue;
          const cut = await isolateGarment(source.imageDataUrl, source.category);
          await saveCutout({ data: { id, imageDataUrl: cut } });
        } catch (error) {
          console.warn("[cutout] kept the original photo", id, error);
        }
      }
      void invalidateWardrobe();
    } finally {
      setCuttingOut(false);
    }
  }

  /**
   * The steps after the render, one after the other (both replace the render, so
   * running them together could lose one), then the server releases the result.
   */
  async function finishSteps(jobId: string) {
    await addPieces.mutateAsync(jobId).catch(() => {});
    await keepFace.mutateAsync(jobId).catch(() => {});
    await finishTryOnJob({ data: { jobId } }).catch(() => {});
  }

  // A drape left half-done (the page closed before the face went back) is finished
  // the next time this page is open, once, while nothing else is draping.
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    if (run.isPending) return;
    const left = (jobs.data ?? []).find((job) => job.finishing && job.id !== finishingId && !resumed.current.has(job.id));
    if (!left) return;
    resumed.current.add(left.id);
    void finishSteps(left.id).finally(() => void invalidateJobs());
  });

  /**
   * One drape, start to end: cut the pieces out, render, add the outer layer and
   * accessories, then put the face back. The percentage covers all of it, and
   * the result only shows (and "Fit ready" only fires) once the last step is done.
   */
  const run = useMutation({
    onMutate: () => setDrapingSince(Date.now()),
    mutationFn: async () => {
      if (!activePhoto) throw new Error("Add a body photo first");
      if (selectedIds.length === 0) throw new Error("Pick at least one piece to try on");
      // Load the face models while the render runs, so the last step doesn't wait on a download.
      void import("@/lib/face-paste").then((module) => module.warmFacePaste()).catch(() => {});
      await cutOutPieces(selectedIds);
      const job = await queueTryOn({
        data: { bodyPhotoId: activePhoto, garmentIds: selectedIds },
      });
      setFinishingId(job.id);
      void invalidateJobs();
      const result = await processTryOn({ data: { jobId: job.id } });
      if (result.status !== "failed") await finishSteps(result.id);
      return result;
    },
    onSuccess: (result) => {
      haptic(result.status === "failed" ? [30, 60, 30] : [15, 40, 15]);
      // A failed own key is recorded server-side; refresh so the notice shows.
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      if (result.status === "failed") {
        toast.error(result.error ?? "The try-on failed");
        return;
      }
      toast.success("Fit ready");
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: async () => {
      // Fetch the finished render first, then reveal it, so the old picture never flashes.
      await invalidateJobs();
      setFinishingId(null);
    },
  });

  /** Warns once before re-rendering a pair that already has a result. */
  function handleRun() {
    if (existingRender && confirmedPair !== pairKey) {
      setConfirmedPair(pairKey);
      showStage();
      toast.info("You've already tried this outfit", {
        description: "It's on screen now. Tap Drape again for a new take.",
      });
      return;
    }
    showStage();
    haptic();
    run.mutate();
  }

  const dropJob = useMutation({
    mutationFn: (id: string) => removeTryOn({ data: { id } }),
    ...optimistic(queryClient, tryOnJobsQuery.queryKey, (old: TryOnJobsData, id: string) =>
      old.filter((job) => job.id !== id),
    ),
  });

  /** Deletes a render with a 5-second Undo instead of a confirm dialog. */
  function dropResult(id: string) {
    deleteWithUndo(
      queryClient,
      tryOnJobsQuery.queryKey,
      (old: TryOnJobsData) => old.filter((job) => job.id !== id),
      "Try-on deleted",
      () => dropJob.mutate(id),
    );
  }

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
        data: { name: vars.name, notes: "Saved from Try on", garmentIds: vars.garmentIds },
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
      saveAsLook.mutate({ garmentIds: ids, name: job.garmentName ?? "Try-on look" });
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
            className={`h-4 w-4 ${askStylist.isPending && askStylist.variables === job.id ? "animate-pulse" : ""}`}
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
              <Share2 className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} />
            </IconAction>
          )}
        </ShareDialog>
      </>
    );
  }

  /** Body shots, collapsed to the current one at the stage's bottom-left (clear
   * of the face); tap it to fan the rest out upward, plus one to add or manage. */
  const others = bodyPhotos.filter((photo) => photo.id !== activePhoto);
  const current = bodyPhotos.find((photo) => photo.id === activePhoto) ?? null;
  const photoSwitcher = (
    <div data-photo-switcher className="flex flex-col-reverse items-center gap-2">
      <button
        type="button"
        onClick={() => setSwitcherOpen((open) => !open)}
        aria-expanded={switcherOpen}
        aria-label={switcherOpen ? "Hide body shots" : "Change body shot"}
        className="relative h-11 w-11 shrink-0 rounded-full ring-2 ring-white shadow-[0_8px_20px_-8px_rgb(0_0_0/0.6)] transition-transform active:scale-95"
      >
        <span className="block h-full w-full overflow-hidden rounded-full">
          <SmartImage src={current?.thumbSrc ?? null} alt="" fallback="" loading="eager" />
        </span>
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background ring-2 ring-white">
          <ChevronUp className={`h-3 w-3 transition-transform ${switcherOpen ? "rotate-180" : ""}`} />
        </span>
      </button>
      {switcherOpen ? (
        <div className="flex flex-col-reverse items-center gap-2 rounded-full bg-black/35 p-1.5 backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200">
          {others.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => {
                setSelectedPhoto(photo.id);
                setSwitcherOpen(false);
              }}
              aria-label={photo.is_primary ? "Use default body shot" : "Use this body shot"}
              className="h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-white/70 transition-transform active:scale-95"
            >
              <SmartImage src={photo.thumbSrc} alt="" fallback="" loading="eager" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setSwitcherOpen(false);
              setPhotoOpen(true);
            }}
            aria-label="Edit body shots"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
  const stageSize = "h-[min(54vh,32rem)] lg:h-auto lg:aspect-[3/4]";

  /** The live stage: the render for the current picks, in progress, or a prompt. */
  const stage = (
    <Stage
      draping={run.isPending || addPieces.isPending || keepFace.isPending}
      drapingSince={drapingSince}
      drapingLabel={
        cuttingOut
          ? "Cutting out your pieces"
          : addPieces.isPending
          ? "Adding the outer layer and accessories"
          : keepFace.isPending
            ? "Putting your face back"
            : undefined
      }
      photoSrc={activePhotoSrc}
      render={existingRender?.resultSrc ? existingRender : null}
      onOpen={(id) => setPreviewId(id)}
      onDownload={saveImage}
      actions={existingRender ? shareAction(existingRender) : null}
      onDelete={dropResult}
      onAddMissing={addPieces.isPending ? undefined : (id) => addPieces.mutate(id)}
      onAddPhoto={() => setPhotoOpen(true)}
      overlay={bodyPhotos.length ? photoSwitcher : null}
      className={stageSize}
      emptyHint={
        activePhoto
          ? selectedIds.length
            ? "Run the try-on to see this fit here."
            : "Pick a piece from your wardrobe."
          : "Add a body shot to start draping."
      }
    />
  );

  const canDrape = !run.isPending && Boolean(activePhoto) && selectedIds.length > 0;
  const drapeLabel = run.isPending ? "Draping the fit…" : existingRender ? "Drape again" : "Drape it";

  return (
    <div
      className={`mx-auto w-full max-w-[1600px] overflow-x-clip px-4 sm:px-8 sm:pb-10 ${
        !showResults && selectedIds.length > 0 ? "pb-24 lg:pb-10" : "pb-6"
      }`}
    >
      <PageTop
        title={showResults ? "Your try-ons" : "Try on"}
        note={
          showResults
            ? settings.data?.autoDeleteTryOns
              ? "Unsaved try-ons go after 30 days."
              : `${allJobs.length} ${allJobs.length === 1 ? "fit" : "fits"}`
            : selectedIds.length
              ? `${selectedIds.length} ${selectedIds.length === 1 ? "piece" : "pieces"} picked`
              : "Pick pieces, then drape"
        }
        action={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-label="Add piece"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-card shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" />
          </button>
        }
      />

      <KeyIssueNotice className="mb-4" />

      <GarmentDialog open={addOpen} onOpenChange={setAddOpen} />

      {/* Both views stay mounted, so switching tabs keeps picks and scroll positions. */}
      <div hidden={showResults} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
        <section className="min-w-0">
          {/* Phones: the stage leads, the picker sits under it. */}
          <div ref={stageRef} className="scroll-mt-20 lg:hidden">
            {stage}
          </div>

          <div className="mt-6 lg:mt-0">
            {wardrobe.isPending ? (
              <div className="flex gap-3 overflow-hidden">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="aspect-[3/4] w-[7.25rem] shrink-0 rounded-2xl" />
                ))}
              </div>
            ) : garments.length === 0 ? (
              <p className="copy rounded-3xl bg-card px-5 py-10 text-center text-muted-foreground">
                Your wardrobe is empty. Add a piece first.
              </p>
            ) : (
              <LayerPicker
                layers={[
                  {
                    key: "top",
                    title: "Top",
                    garments: topRail,
                    empty: "No tops in your wardrobe yet.",
                    isSelected: (id) => topId === id,
                    onPick: (id) => setSelection({ topId: topId === id ? null : id }),
                    blockedBy: dressPicked ? "A dress covers top and bottom. Remove the dress to pick a top." : null,
                  },
                  {
                    key: "bottom",
                    title: "Bottom",
                    garments: bottomRail,
                    empty: "No bottoms in your wardrobe yet.",
                    isSelected: (id) => bottomId === id,
                    onPick: (id) => setSelection({ bottomId: bottomId === id ? null : id }),
                    blockedBy: dressPicked ? "A dress covers top and bottom. Remove the dress to pick bottoms." : null,
                  },
                  {
                    key: "dress",
                    title: "Dress",
                    hint: "A dress drapes top to bottom, so it goes on alone (outer layers and extras still work).",
                    garments: dressRail,
                    empty: "No dresses in your wardrobe yet.",
                    isSelected: (id) => topId === id,
                    onPick: (id) => setSelection({ topId: topId === id ? null : id }),
                    blockedBy:
                      !dressPicked && (topId || bottomId)
                        ? "A dress replaces top and bottom. Remove your top and bottoms to pick one."
                        : null,
                  },
                  {
                    key: "outer",
                    title: "Outer",
                    garments: outerRail,
                    empty: "No jackets or coats in your wardrobe yet.",
                    isSelected: (id) => outerId === id,
                    onPick: (id) => setSelection({ outerId: outerId === id ? null : id }),
                  },
                  {
                    key: "extras",
                    title: "Extras",
                    hint: "Pick as many as you like. Three go on at once; more take a little longer.",
                    garments: accessoryRail,
                    empty: "No accessories catalogued yet.",
                    isSelected: (id) => accessoryIds.includes(id),
                    onPick: toggleAccessory,
                  },
                ]}
              />
            )}
          </div>

          {existingRender ? (
            <div className="mt-4 rounded-3xl bg-card p-4" aria-live="polite">
              <p className="micro text-muted-foreground">How it looks on you</p>
              {existingRender.noteScore != null ? (
                <p className="copy-sm mt-2">
                  <span className="font-medium">{existingRender.noteScore}/10</span>
                  {existingRender.noteOverall ? <> · {existingRender.noteOverall}</> : null}
                </p>
              ) : (
                <p className="copy-sm mt-2 text-muted-foreground">
                  {rateJob.isPending && rateJob.variables === existingRender.id ? (
                    "Rating the try-on…"
                  ) : (
                    <button
                      type="button"
                      onClick={() => rateJob.mutate(existingRender.id)}
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      Rate this try-on
                    </button>
                  )}
                </p>
              )}
            </div>
          ) : selectedIds.length > 1 && jobs.isSuccess ? (
            <div className="mt-4 rounded-3xl bg-card p-4" aria-live="polite">
              <p className="micro text-muted-foreground">Stylist's take</p>
              {feedbackKey !== selectionKey || feedback.isFetching ? (
                <p className="copy-sm mt-2 text-muted-foreground">Thinking…</p>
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

          {/* Desktop: the Drape button sits under the picker. Phones get the floating one. */}
          <div className="mt-6 hidden lg:block">
            <button onClick={handleRun} disabled={!canDrape} className={`${primaryPill} w-full py-4`}>
              <Sparkles className="h-4 w-4" />
              {drapeLabel}
            </button>
          </div>
        </section>

        {/* Desktop: the result stage tracks the page so results never need scrolling to. */}
        <aside className="hidden lg:block">
          <div className="sticky top-24">{stage}</div>
        </aside>
      </div>

      {/* Phones: a floating Drape pill above the tab bar once something is picked. */}
      {!showResults && selectedIds.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-30 flex justify-center px-4 lg:hidden">
          <button
            onClick={handleRun}
            disabled={!canDrape}
            className={`${primaryPill} drape-cta pointer-events-auto px-7 py-4 shadow-[0_18px_40px_-14px_rgb(0_0_0/0.6)]`}
          >
            <Sparkles className="h-4 w-4" />
            {drapeLabel}
          </button>
        </div>
      ) : null}

      <section hidden={!showResults}>
        {!isMobile && pageCount > 1 ? (
          <div className="flex items-center justify-end gap-3 pb-4">
            <span className="micro text-muted-foreground">
              {safePage + 1} / {pageCount}
            </span>
            <IconAction tip="Previous" onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </IconAction>
            <IconAction tip="Next" onClick={() => setPage((p) => (p + 1) % pageCount)}>
              <ChevronRight className="h-3.5 w-3.5" />
            </IconAction>
          </div>
        ) : null}
        {jobs.isPending ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: pageSize }).map((_, index) => (
              <div key={index} className={softCard}>
                <Skeleton className={`aspect-[3/4] ${cardMedia}`} />
                <Skeleton className="mx-1.5 mt-3 h-3 w-2/3 rounded-full" />
                <Skeleton className="mx-1.5 mb-2 mt-2 h-3 w-1/3 rounded-full" />
              </div>
            ))}
          </div>
        ) : jobs.error ? (
          <p className="copy py-10 text-destructive">{(jobs.error as Error).message}</p>
        ) : (jobs.data ?? []).length === 0 ? (
          <p className="copy rounded-3xl bg-card px-5 py-12 text-center text-muted-foreground">Nothing here yet. Drape a fit and it lands here.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {/* Phones: every try-on, two per row, scrolling down. Desktop: pages. */}
            {(isMobile ? allJobs : pagedJobs).map((job) => (
              <ResultCard
                key={job.id}
                job={job}
                onOpen={() => setPreviewId(job.id)}
                onSave={() => saveJob(job)}
                saving={toggleSaved.isPending}
                onDownload={() => saveImage(job.id)}
                actions={shareAction(job)}
                onDelete={() => dropResult(job.id)}
                adding={addPieces.isPending && addPieces.variables === job.id}
                onAddMissing={addPieces.isPending ? undefined : () => addPieces.mutate(job.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Body shots: upload and manage, kept out of the main flow. */}
      <BodyShotsDialog
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        photos={bodyPhotos}
        activeId={activePhoto}
        draft={photoDraft}
        onDraft={setPhotoDraft}
        onUpload={(imageDataUrl) => uploadPhoto.mutate(imageDataUrl)}
        uploading={uploadPhoto.isPending}
        onSelect={setSelectedPhoto}
        onMakeDefault={(id) => primary.mutate(id)}
        onDelete={(id) => dropPhoto.mutate(id)}
      />

      <Dialog open={Boolean(previewJob)} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto border-border p-3 sm:p-4">
          <DialogTitle className="micro">
            {previewJob?.garmentName ?? "Try-on result"}
          </DialogTitle>
          {previewJob?.resultSrc ? (
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-3">
                <img
                  src={previewJob.resultSrc}
                  alt={previewJob.garmentName ?? "Try-on result"}
                  className="max-h-[70vh] w-full rounded-2xl object-contain"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      saveImage(previewJob.id)
                    }
                    className="micro inline-flex items-center justify-center gap-2 bg-secondary px-4 py-2.5 transition-colors hover:bg-sand"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                  <button
                    onClick={() => askStylist.mutate(previewJob.id)}
                    disabled={askStylist.isPending}
                    className="micro inline-flex items-center justify-center gap-2 bg-secondary px-4 py-2.5 transition-colors hover:bg-sand disabled:opacity-40"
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
                        className="micro inline-flex items-center justify-center gap-2 bg-secondary px-4 py-2.5 transition-colors hover:bg-sand disabled:opacity-40"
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
                    className={`micro inline-flex items-center justify-center gap-2 px-4 py-2.5 transition-colors disabled:opacity-40 ${
                      previewJob.is_saved ? "bg-foreground text-background" : "bg-sand text-sand-foreground"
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
