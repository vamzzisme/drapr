import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isDress, pieceKind } from "@/lib/style-rules";
import { applicableStyling, naturalStyling, STYLING, stylingChoices, wantsFineDetail, type Styling, type StylingKey } from "@/lib/drape-styling";
import { closeUpHint, fitsShot, isCloseUp, REGIONS, regionOf, type ShotLabel } from "@/lib/body-shots";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  Columns2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Flag,
  Layers,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { GarmentDialog } from "@/components/atelier/garment-dialog";
import { InfoTip } from "@/components/atelier/info-tip";
import { FitDetails } from "@/components/atelier/fit-details";
import { LayerPicker } from "@/components/atelier/garment-rails";
import { cardMedia, PageTop, primaryPill, softCard } from "@/components/atelier/page-top";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ShareDialog } from "@/components/atelier/share-dialog";
import { haptic } from "@/lib/haptics";
import { IconAction } from "@/components/atelier/icon-action";
import { BodyShotsDialog, ReportDrape, ResultCard, Stage } from "@/components/atelier/try-on-parts";
import { CompareLooks } from "@/components/atelier/compare-looks";
import { PillTrack } from "@/components/atelier/pill-track";
import { SmartImage } from "@/components/atelier/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { accountQuery, adminStatusQuery, isPendingId, optimistic, refreshColouringInBackground, settingsQuery, stylistChatsQuery, tryOnJobsQuery, wardrobeQuery, type StylistChatsData, type TryOnJobsData, type WardrobeData } from "@/lib/queries";
import { DRAPE_STALE_MS, getDrape, setDrape, useDrape } from "@/lib/drape-session";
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
  getBodyShotPixels,
  getDetailInputs,
  saveTryOnDetail,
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
  sendFeedback,
  shareTryOn,
  suggestStyling,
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
  /** On a close-up only the pieces that belong in frame drape; other picks wait for a full-body shot. */
  const activeLabel = bodyPhotos.find((photo) => photo.id === activePhoto)?.label ?? null;
  const closeUp = isCloseUp(activeLabel) ? activeLabel : null;
  // The drape in progress stays hidden (stage and results) until every step has run,
  // so its face and layers never change after it shows up.
  // The drape in progress lives outside this page (drape-session), so leaving
  // Try on mid-drape and coming back still shows the animation.
  const drape = useDrape();
  const finishingId = drape?.finishingId ?? null;
  const allJobs = (jobs.data ?? []).filter((job) => job.id !== finishingId);
  /** Results filter: every try-on, or only the saved looks. */
  const [savedOnly, setSavedOnly] = useState(false);
  /** Compare mode: null is off, otherwise the ids picked so far (two opens the dialog). */
  const [comparing, setComparing] = useState<string[] | null>(null);
  /** A look opened from Compare: closing it brings the comparison back. */
  const [compareBack, setCompareBack] = useState<string[] | null>(null);
  const savedCount = allJobs.filter((job) => job.is_saved).length;
  const shownJobs = savedOnly ? allJobs.filter((job) => job.is_saved) : allJobs;
  const pageCount = Math.max(1, Math.ceil(shownJobs.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pagedJobs = shownJobs.slice(safePage * pageSize, safePage * pageSize + pageSize);

  // Declared before `wearable`, which reads it (a later const crashed the page).
  // One of each kind (an older saved pick could hold two tops or two watches): the first wins.
  const kinds = new Set<string>();
  const selectedIds = [topId, bottomId, outerId, ...accessoryIds].filter((id): id is string => {
    const garment = id ? garments.find((item) => item.id === id) : undefined;
    if (!id || !fitsShot(closeUp, garment?.category ?? "")) return false;
    const kind = garment ? pieceKind(garment) : id;
    if (kinds.has(kind)) return false;
    kinds.add(kind);
    return true;
  });

  // Pieces cut for the other side don't drape well on this wearer, so they're
  // left out of the rails (anything already picked stays visible). The owner
  // sees everything, to test any piece on any body.
  const isOwner = useQuery(adminStatusQuery).data?.isAdmin === true;
  const dressesAs = isOwner ? "any" : (account.data?.profile?.dressesAs ?? "any");
  const wearable = garments.filter(
    (garment) =>
      dressesAs === "any" ||
      garment.fit_for === "unisex" ||
      garment.fit_for === dressesAs ||
      selectedIds.includes(garment.id),
  );
  const topRail = wearable.filter((garment) => garment.category === "tops" && !isDress(garment));
  /** A dress fills the top slot and covers the bottom too. */
  // By name too: a dress the tagger filed under tops still goes on alone.
  const dressRail = wearable.filter(isDress);
  const pickedTop = garments.find((garment) => garment.id === topId);
  const dressPicked = !!pickedTop && isDress(pickedTop);
  // An older saved pick may hold a dress and bottoms together; the dress wins.
  useEffect(() => {
    const layers = accessoryIds.filter((id) => ["tops", "outerwear"].includes(garments.find((g) => g.id === id)?.category ?? ""));
    if (dressPicked && (bottomId || outerId || layers.length)) {
      setSelection({ bottomId: null, outerId: null, accessoryIds: accessoryIds.filter((id) => !layers.includes(id)) });
    }
  }, [dressPicked, bottomId, outerId, accessoryIds, garments, setSelection]);
  /** Jackets and coats layer over the top instead of replacing it. */
  const outerRail = wearable.filter((garment) => garment.category === "outerwear" && !isDress(garment));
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
      topId: (picked.find(isDress) ?? picked.find((g: Garment) => g.category === "tops"))?.id ?? null,
      // A dress goes on alone, so staged outer layers and bottoms are dropped with one.
      outerId: picked.some(isDress)
        ? null
        : (picked.find((g: Garment) => g.category === "outerwear" && !isDress(g))?.id ?? null),
      bottomId: picked.some(isDress)
        ? null
        : (picked.find((g: Garment) => g.category === "bottoms")?.id ?? null),
      accessoryIds: picked
        .filter((g: Garment) => !["tops", "dresses", "outerwear", "bottoms"].includes(g.category))
        .map((g: Garment) => g.id),
    });
  }, [stagedParam, garments, setSelection]);

  // Shoes need feet in the photo: checked once per body shot, in the browser, only when shoes are picked.
  const shoesPicked = selectedIds.some((id) => garments.find((garment) => garment.id === id)?.category === "footwear");
  const feetCheck = useQuery({
    queryKey: ["feet-in-frame", activePhoto],
    enabled: shoesPicked && !closeUp && !!activePhoto,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { image } = await getBodyShotPixels({ data: { id: activePhoto! } });
      if (!image) return true;
      const { findRegions } = await import("@/lib/body-regions");
      return (await findRegions(image)).feetInFrame;
    },
  });
  const feetMissing = shoesPicked && feetCheck.data === false;

  // How the picks are worn (tucked, rolled, closed...). Only choices that fit the picks are sent.
  const [styling, setStyling] = useState<Styling>({});
  const pickedPieces = selectedIds
    .map((id) => garments.find((garment) => garment.id === id))
    .filter((garment): garment is Garment => !!garment);
  const styleChoices = closeUp ? [] : stylingChoices(pickedPieces, { ...naturalStyling(pickedPieces), ...styling });
  // The garment's own way of being worn is pre-selected; taps only change it.
  const chosenStyling = applicableStyling({ ...naturalStyling(pickedPieces), ...styling }, pickedPieces);
  const styled = Object.keys(applicableStyling(styling, pickedPieces)).length > 0;
  const stylistPick = useQuery({
    queryKey: ["styling-pick", selectedIds.slice().sort().join("+")],
    queryFn: () => suggestStyling({ data: { garmentIds: selectedIds } }),
    enabled: styleChoices.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  /** Detailed drapes go to the finer model; the loading line turns green for them. */
  const fineDetail = wantsFineDetail(chosenStyling, pickedPieces);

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

  /**
   * Remix: start from a finished drape and add pieces on top. The look's own
   * pieces are picked for it; the drape keeps them and draws only the new ones
   * onto that render.
   */
  const [remixId, setRemixId] = useState<string | null>(null);
  const remixJob = allJobs.find((job) => job.id === remixId && job.status === "succeeded") ?? null;
  /** A remix only adds an outer layer (when the look has none) and extras. */
  const remixIds = remixJob ? (remixJob.garment_ids?.length ? remixJob.garment_ids : remixJob.garment_id ? [remixJob.garment_id] : []) : [];
  const remixHasOuter = remixIds.some((id) => garments.find((g) => g.id === id)?.category === "outerwear");
  const remixClothes = remixJob ? "A remix adds an outer layer or extras. Start a new drape to change the clothes." : null;
  useEffect(() => {
    if (remixJob && activePhoto && remixJob.body_photo_id !== activePhoto) setRemixId(null);
  }, [remixJob, activePhoto]);
  function startRemix(job: TryOnJob) {
    const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
    const picked = ids.map((id) => garments.find((g) => g.id === id)).filter((g): g is Garment => !!g);
    const dress = picked.find(isDress);
    const top = dress ?? picked.find((g) => g.category === "tops");
    const outer = dress ? undefined : picked.find((g) => g.category === "outerwear");
    const bottom = dress ? undefined : picked.find((g) => g.category === "bottoms");
    setSelection({
      photoId: job.body_photo_id,
      topId: top?.id ?? null,
      bottomId: bottom?.id ?? null,
      outerId: outer?.id ?? null,
      accessoryIds: picked.filter((g) => g !== top && g !== outer && g !== bottom).map((g) => g.id),
    });
    setRemixId(job.id);
    setFreshNext(false);
    setPreviewId(null);
    setCompareBack(null);
    // From Results, go back to the stage where the pieces are picked.
    void navigate({ to: "/try-on", search: {} }).then(() => requestAnimationFrame(showStage));
    toast.info("Remixing this look", { description: "Add an outer layer or extras, then Drape. Everything already in it stays." });
  }

  /** A drape that came out wrong goes to the owner's inbox with its id. */
  async function reportDrape(jobId: string, report: { reason: string; note: string }) {
    try {
      await sendFeedback({
        data: {
          kind: "bug",
          message: `Drape report · ${report.reason} · job ${jobId}${report.note ? ` · ${report.note}` : ""}`,
          pagePath: "/try-on",
          userAgent: navigator.userAgent,
        },
      });
      toast.success("Thanks, we'll look at this drape");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't send the report");
      throw error;
    }
  }

  const kindOf = (id: string) => {
    const garment = garments.find((item) => item.id === id);
    return garment ? pieceKind(garment) : id;
  };
  /** One top and one outer layer per drape: a new pick replaces the old one. */
  function pickLayer(slot: "topId" | "outerId", id: string) {
    const first = slot === "topId" ? topId : outerId;
    setSelection({ [slot]: first === id ? null : id });
  }
  const isLayer = (first: string | null, id: string) => first === id;

  /**
   * After a drape, the next tap starts a new outfit instead of adding to the one
   * just draped, so nobody has to scroll back and untick every piece. Tapping a
   * piece that's already on (or "Keep these") edits the draped set instead.
   */
  const [freshNext, setFreshNext] = useState(false);
  const fresh =
    (pick: (id: string) => void, start: (id: string) => Parameters<typeof setSelection>[0]) =>
    (id: string) => {
      if (freshNext && !selectedIds.includes(id)) {
        setSelection({ topId: null, bottomId: null, outerId: null, accessoryIds: [], ...start(id) });
      } else pick(id);
      setFreshNext(false);
    };

  /** Extras of different types together; a second of the same type replaces the first. */
  function toggleAccessory(id: string) {
    setSelection({
      accessoryIds: accessoryIds.includes(id)
        ? accessoryIds.filter((value) => value !== id)
        : [...accessoryIds.filter((value) => kindOf(value) !== kindOf(id)), id],
    });
  }

  const invalidateWardrobe = () => queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
  const invalidateJobs = () => queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });

  const uploadPhoto = useMutation({
    mutationFn: (vars: { imageDataUrl: string; label: ShotLabel | null }) => addBodyShot({ data: vars }),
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
        toast.success("The rest of your look is on");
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
      const { person, render, eyewear } = await getFacePasteInputs({ data: { jobId } });
      if (!person || !render) return false;
      const { pasteFace } = await import("@/lib/face-paste");
      const image = await pasteFace(person, render, { keepEyes: eyewear });
      if (!image) return false;
      await saveFacePastedTryOn({ data: { jobId, imageDataUrl: image } });
      return true;
    },
    onSettled: () => void invalidateJobs(),
    // The render is still good without it, so a failure here isn't the user's problem.
    onError: (error) => console.warn("[face-paste]", error),
  });

  /**
   * Zoom-ins of the extras: the face, a wrist and the feet are found in the
   * finished render, cut out, enlarged and saved as one row shown along the
   * top, so a watch or shoes can be seen. They come from the drape itself, so
   * they match it exactly. Quietly does nothing when no part is found.
   */
  const addDetails = useMutation({
    mutationFn: async (jobId: string) => {
      const { render, pieces } = await getDetailInputs({ data: { jobId } });
      if (!render || pieces.length === 0) return false;
      const { findRegions, cropRegion, rowOfTiles } = await import("@/lib/body-regions");
      const regions = await findRegions(render);
      const tiles = await Promise.all(
        REGIONS.filter((region) => regions[region] && pieces.some((piece) => regionOf(piece) === region)).map(
          (region) => cropRegion(render, regions[region]!, 512),
        ),
      );
      if (tiles.length === 0) return false;
      await saveTryOnDetail({ data: { jobId, imageDataUrl: await rowOfTiles(tiles) } });
      return true;
    },
    onError: (error) => console.warn("[close-up]", error),
  });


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
    setDrape({ stage: "cutting" });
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
      setDrape({ stage: null });
    }
  }

  /**
   * The steps after the render, one after the other (both replace the render, so
   * running them together could lose one), then the server releases the result.
   */
  async function finishSteps(jobId: string) {
    if (getDrape()?.live) setDrape({ stage: "adding" });
    await addPieces.mutateAsync(jobId).catch(() => {});
    if (getDrape()?.live) setDrape({ stage: "face" });
    await keepFace.mutateAsync(jobId).catch(() => {});
    if (getDrape()?.live) setDrape({ stage: "details" });
    await addDetails.mutateAsync(jobId).catch(() => {});
    await finishTryOnJob({ data: { jobId } }).catch(() => {});
  }

  // A drape left half-done (the page closed before the face went back) is finished
  // the next time this page is open, once, while nothing else is draping.
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    if (drape?.live) return;
    const left = (jobs.data ?? []).find((job) => job.finishing && job.id !== finishingId && !resumed.current.has(job.id));
    if (!left) return;
    resumed.current.add(left.id);
    void finishSteps(left.id).finally(() => void invalidateJobs());
  });

  // After a reload the drape's promise is gone; keep the animation while its job
  // is still working, and end it once the job is done, failed or too old.
  useEffect(() => {
    if (!drape || drape.live || !jobs.data) return;
    const job = jobs.data.find((item) => item.id === drape.finishingId);
    const working = job && (job.status === "queued" || job.status === "running" || job.finishing);
    if (!working || Date.now() - drape.since > DRAPE_STALE_MS) setDrape(null);
  }, [drape, jobs.data]);

  /**
   * One drape, start to end: cut the pieces out, render, add the outer layer and
   * accessories, then put the face back. The percentage covers all of it, and
   * the result only shows (and "Fit ready" only fires) once the last step is done.
   */
  const run = useMutation({
    onMutate: () => setDrape({ since: Date.now(), finishingId: null, stage: null, live: true, fine: fineDetail }),
    mutationFn: async () => {
      if (!activePhoto) throw new Error("Add a body photo first");
      if (selectedIds.length === 0) throw new Error("Pick at least one piece to try on");
      // Load the face models while the render runs, so the last step doesn't wait on a download.
      void import("@/lib/face-paste").then((module) => module.warmFacePaste()).catch(() => {});
      await cutOutPieces(selectedIds);
      const job = await queueTryOn({
        data: { bodyPhotoId: activePhoto, garmentIds: selectedIds, ...(remixJob ? { baseJobId: remixJob.id } : {}) },
      });
      setDrape({ finishingId: job.id });
      void invalidateJobs();
      const result = await processTryOn({ data: { jobId: job.id, styling: chosenStyling } });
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
      if (!remixJob) setFreshNext(true);
      setRemixId(null);
      toast.success("Fit ready");
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: async () => {
      // Fetch the finished render first, then reveal it, so the old picture never flashes.
      await invalidateJobs();
      setDrape(null);
    },
  });

  /** Warns once before re-rendering a pair that already has a result. */
  function handleRun() {
    // A new way of wearing the same pieces is a new drape, not a repeat.
    if (existingRender && !styled && confirmedPair !== pairKey) {
      setConfirmedPair(pairKey);
      showStage();
      toast.info("You've already tried this outfit", {
        description: "It's on screen now. Tap Drape again for a new take.",
      });
      return;
    }
    showStage();
    haptic();
    if (feetMissing) toast.warning("Your feet aren't in this body shot, so the shoes won't show.");
    else if (shoesPicked) toast.info("Shoes go on last, so this drape takes a minute longer.");
    run.mutate();
  }

  const dropJob = useMutation({
    mutationFn: (id: string) => removeTryOn({ data: { id } }),
    ...optimistic(queryClient, tryOnJobsQuery.queryKey, (old: TryOnJobsData, id: string) =>
      old.filter((job) => job.id !== id),
    ),
  });

  /** Deletes a render; every delete button asks first (ConfirmDelete), so no Undo here. */
  function dropResult(id: string) {
    dropJob.mutate(id, { onSuccess: () => toast.success("Try-on deleted") });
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

  /** Body shots, collapsed to the current one at the stage's top-right; tap it
   * to fan the rest out downward, plus a button to edit them. */
  const others = bodyPhotos.filter((photo) => photo.id !== activePhoto);
  const current = bodyPhotos.find((photo) => photo.id === activePhoto) ?? null;
  const photoSwitcher = (
    <div data-photo-switcher className="flex flex-col items-center gap-2">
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
        <span className="absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background ring-2 ring-white">
          <ChevronUp className={`h-3 w-3 transition-transform ${switcherOpen ? "" : "rotate-180"}`} />
        </span>
      </button>
      {switcherOpen ? (
        <div className="flex flex-col items-center gap-2 rounded-full bg-black/35 p-1.5 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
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
      draping={Boolean(drape) || addPieces.isPending || keepFace.isPending || addDetails.isPending}
      drapingSince={drape?.since}
      drapingFine={!!drape?.fine}
      drapingLabel={
        drape?.stage === "cutting"
          ? "Cutting out your pieces"
          : drape?.stage === "adding" || addPieces.isPending
          ? "Adding your shoes, layers and extras"
          : drape?.stage === "face" || keepFace.isPending
            ? "Putting your face back"
            : drape?.stage === "details" || addDetails.isPending
              ? "Zooming in on your extras"
              : undefined
      }
      photoSrc={remixJob?.resultSrc ?? activePhotoSrc}
      render={existingRender?.resultSrc ? existingRender : null}
      onOpen={(id) => setPreviewId(id)}
      onDownload={saveImage}
      actions={existingRender ? shareAction(existingRender) : null}
      onDelete={dropResult}
      onAddMissing={addPieces.isPending ? undefined : (id) => addPieces.mutate(id)}
      onAddPhoto={() => setPhotoOpen(true)}
      overlay={bodyPhotos.length ? photoSwitcher : null}
      caption={
        existingRender ? (
          existingRender.noteScore != null ? (
            <p aria-live="polite">
              <span className="font-semibold">★ {existingRender.noteScore}/10</span>
              {existingRender.noteOverall ? <span className="text-white/85"> · {existingRender.noteOverall}</span> : null}
            </p>
          ) : rateJob.isPending && rateJob.variables === existingRender.id ? (
            <p aria-live="polite">Rating the try-on…</p>
          ) : (
            <button
              type="button"
              onClick={() => rateJob.mutate(existingRender.id)}
              className="inline-flex items-center gap-1.5 underline underline-offset-4"
            >
              <Star className="h-3.5 w-3.5" /> Rate this try-on
            </button>
          )
        ) : null
      }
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

  const canDrape = !drape && Boolean(activePhoto) && selectedIds.length > 0;
  const drapeLabel = drape ? "Draping the fit…" : existingRender ? "Drape again" : "Drape it";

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
              ? "Unsaved try-ons go after 15 days."
              : `${allJobs.length} ${allJobs.length === 1 ? "fit" : "fits"}`
            : selectedIds.length
              ? `${selectedIds.length} ${selectedIds.length === 1 ? "piece" : "pieces"} picked`
              : "Pick pieces, then drape"
        }
        action={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className={primaryPill}
          >
            <Plus className="h-4 w-4" /> Add piece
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
            {remixJob ? (
              <div className="mb-4 flex items-center gap-3 rounded-3xl bg-card p-3">
                {remixJob.resultThumb ?? remixJob.resultSrc ? (
                  <img src={(remixJob.resultThumb ?? remixJob.resultSrc)!} alt="" className="h-14 w-11 shrink-0 rounded-xl object-cover" />
                ) : null}
                <p className="copy-sm flex-1">
                  <span className="font-semibold">Remixing a look.</span>{" "}
                  <span className="text-muted-foreground">What's in it stays; add an outer layer or extras and Drape.</span>
                </p>
                <button type="button" onClick={() => setRemixId(null)} className="ui-label rounded-full bg-secondary px-3.5 py-2 hover:bg-sand">
                  Cancel
                </button>
              </div>
            ) : freshNext ? (
              <div className="mb-4 flex items-center gap-3 rounded-3xl bg-card p-3 pl-4">
                <p className="copy-sm flex-1">
                  <span className="font-semibold">Draped.</span>{" "}
                  <span className="text-muted-foreground">Your next pick starts a new outfit.</span>
                </p>
                <button type="button" onClick={() => setFreshNext(false)} className="ui-label rounded-full bg-secondary px-3.5 py-2 hover:bg-sand">
                  Keep these
                </button>
              </div>
            ) : null}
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
                layers={closeUp ? [
                  {
                    key: "extras",
                    title: "Extras",
                    hint: `${closeUpHint(closeUp)} Switch to a full-body shot for the whole outfit.`,
                    garments: accessoryRail.filter((garment) => fitsShot(closeUp, garment.category)),
                    empty: "Nothing in your wardrobe goes on this close-up yet.",
                    isSelected: (id) => accessoryIds.includes(id),
                    onPick: fresh(toggleAccessory, (id) => ({ accessoryIds: [id] })),
                  },
                ] : [
                  {
                    key: "top",
                    title: "Top",
                    hint: "Pick a second top to wear it open over the first.",
                    garments: topRail,
                    empty: "No tops in your wardrobe yet.",
                    isSelected: (id) => isLayer(topId, id),
                    onPick: fresh((id) => pickLayer("topId", id), (id) => ({ topId: id })),
                    blockedBy: remixClothes ?? (dressPicked ? "A dress covers top and bottom. Remove the dress to pick a top." : null),
                  },
                  {
                    key: "bottom",
                    title: "Bottom",
                    garments: bottomRail,
                    empty: "No bottoms in your wardrobe yet.",
                    isSelected: (id) => bottomId === id,
                    onPick: fresh((id) => setSelection({ bottomId: bottomId === id ? null : id }), (id) => ({ bottomId: id })),
                    blockedBy: remixClothes ?? (dressPicked ? "A dress covers top and bottom. Remove the dress to pick bottoms." : null),
                  },
                  {
                    key: "dress",
                    title: "Dress",
                    hint: "A dress drapes top to bottom, so it goes on alone. Shoes and extras still work.",
                    garments: dressRail,
                    empty: "No dresses in your wardrobe yet.",
                    isSelected: (id) => topId === id,
                    onPick: fresh((id) => setSelection({ topId: topId === id ? null : id }), (id) => ({ topId: id })),
                    blockedBy: remixClothes ??
                      (!dressPicked && (topId || bottomId || outerId)
                        ? "A dress goes on alone. Remove your top, bottoms and outer layer to pick one."
                        : null),
                  },
                  {
                    key: "outer",
                    title: "Outer",
                    garments: outerRail,
                    empty: "No jackets or coats in your wardrobe yet.",
                    hint: "Pick two to layer them, the second over the first.",
                    isSelected: (id) => isLayer(outerId, id),
                    // In a remix, one outer layer and only when the look had none: no layering.
                    onPick: fresh(
                      (id) => (remixJob ? setSelection({ outerId: outerId === id ? null : id }) : pickLayer("outerId", id)),
                      (id) => ({ outerId: id }),
                    ),
                    blockedBy: remixJob && remixHasOuter
                      ? "This look already has an outer layer. Remix it with extras, or start a new drape."
                      : dressPicked ? "A dress goes on alone. Remove the dress to add an outer layer." : null,
                  },
                  {
                    key: "extras",
                    title: "Extras",
                    hint: "Pick as many as you like. Three go on at once; more take a little longer.",
                    garments: accessoryRail,
                    empty: "No accessories catalogued yet.",
                    isSelected: (id) => accessoryIds.includes(id),
                    onPick: fresh(toggleAccessory, (id) => ({ accessoryIds: [id] })),
                  },
                ]}
              />
            )}
          </div>

          {styleChoices.length ? (
            <div className="mt-4 space-y-3 rounded-3xl bg-card p-4">
              <p className="micro text-muted-foreground">How it's worn</p>
              {stylistPick.data?.why ? (
                <p className="copy-sm flex gap-1.5 text-muted-foreground">
                  <Sparkles aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{stylistPick.data.why}</span>
                </p>
              ) : null}
              {styleChoices.map(({ key, options, title }: { key: StylingKey; options: string[]; title: string }) => (
                <div key={key} className="flex flex-wrap items-center gap-2">
                  <span className="copy-sm w-full text-muted-foreground">{title}</span>
                  {Object.entries(STYLING[key].options)
                    .filter(([value]) => options.includes(value))
                    .map(([value, [label]]) => {
                    const on = chosenStyling[key] === value;
                    const pick = stylistPick.data?.styling[key] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setStyling((old) => ({ ...old, [key]: value }))}
                        title={pick ? "Your stylist's pick" : undefined}
                        className={`rounded-full px-3.5 py-2 text-[13px] ring-1 transition-colors ${
                          on ? "bg-foreground text-background ring-foreground" : "ring-border"
                        }`}
                      >
                        {label}
                        {pick ? (
                          <Sparkles
                            aria-label="Stylist's pick"
                            className={`ml-1 inline h-3.5 w-3.5 align-[-2px] ${on ? "text-background" : "text-amber-600"}`}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
              {fineDetail ? (
                <p className="copy-sm text-emerald-700 dark:text-emerald-400">
                  This one drapes on the fine-detail model: a little slower, sharper folds.
                </p>
              ) : null}
            </div>
          ) : null}

          {feetMissing ? (
            <p role="status" className="copy-sm mt-4 rounded-3xl bg-amber-100 px-4 py-3 text-amber-950">
              Your feet aren't in this body shot, so your shoes won't show. Use a photo that shows you down to your
              toes.
            </p>
          ) : null}

          {/* A draped fit's rating sits on the photo itself (Stage caption). */}
          {existingRender ? null : selectedIds.length > 1 && jobs.isSuccess ? (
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
            <button onClick={handleRun} disabled={!canDrape} data-tour="drape" className={`${primaryPill} w-full py-4`}>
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
            data-tour="drape"
            className={`${primaryPill} drape-cta pointer-events-auto px-7 py-4 shadow-[0_18px_40px_-14px_rgb(0_0_0/0.6)]`}
          >
            <Sparkles className="h-4 w-4" />
            {drapeLabel}
          </button>
        </div>
      ) : null}

      <section hidden={!showResults}>
        <div className="flex items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-2">
          <PillTrack
            label="Show"
            value={savedOnly ? "saved" : "all"}
            onChange={(next) => {
              setSavedOnly(next === "saved");
              setPage(0);
            }}
            options={[
              { value: "all", label: "All", count: allJobs.length },
              { value: "saved", label: "Saved", count: savedCount, icon: <Bookmark className="h-3.5 w-3.5" /> },
            ]}
          />
          <button
            type="button"
            onClick={() => setComparing((value) => (value ? null : []))}
            aria-pressed={Boolean(comparing)}
            className={`ui-label inline-flex items-center gap-1.5 rounded-full px-4 py-3 transition-colors ${
              comparing ? "bg-foreground text-background" : "bg-secondary text-muted-foreground"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" /> {comparing ? "Cancel" : "Compare"}
          </button>
          </div>
        {!isMobile && pageCount > 1 ? (
          <div className="flex items-center justify-end gap-3">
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
        </div>
        {comparing ? (
          <p className="copy-sm mb-3 rounded-2xl bg-sand/60 px-4 py-2.5">
            {comparing.length === 0 ? "Pick two looks to compare." : "Now pick one more."}
          </p>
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
        ) : shownJobs.length === 0 ? (
          <p className="copy rounded-3xl bg-card px-5 py-12 text-center text-muted-foreground">
            No saved looks yet. Tap the bookmark on a try-on to keep it here.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {/* Phones: every try-on, two per row, scrolling down. Desktop: pages. */}
            {(isMobile ? shownJobs : pagedJobs).map((job) => (
              <div
                key={job.id}
                // In compare mode a tap anywhere on the card picks it instead of acting.
                onClickCapture={(event) => {
                  if (!comparing) return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (job.status !== "succeeded") return;
                  setComparing((ids) =>
                    ids?.includes(job.id) ? ids.filter((id) => id !== job.id) : [...(ids ?? []), job.id].slice(-2),
                  );
                }}
                className={`rounded-[1.75rem] transition-shadow ${
                  comparing?.includes(job.id) ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""
                } ${comparing && job.status !== "succeeded" ? "opacity-40" : ""}`}
              >
              <ResultCard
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
              </div>
            ))}
          </div>
        )}
      </section>

      <CompareLooks
        looks={
          comparing?.length === 2
            ? (comparing.map((id) => allJobs.find((job) => job.id === id)).filter(Boolean) as [TryOnJob, TryOnJob])
            : null
        }
        onClose={() => setComparing(null)}
        onOpenLook={(id) => {
          setCompareBack(comparing);
          setComparing(null);
          setPreviewId(id);
        }}
      />

      {/* Body shots: upload and manage, kept out of the main flow. */}
      <BodyShotsDialog
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        photos={bodyPhotos}
        activeId={activePhoto}
        draft={photoDraft}
        onDraft={setPhotoDraft}
        onUpload={(imageDataUrl, label) => uploadPhoto.mutate({ imageDataUrl, label })}
        uploading={uploadPhoto.isPending}
        onSelect={setSelectedPhoto}
        onMakeDefault={(id) => primary.mutate(id)}
        onDelete={(id) => dropPhoto.mutate(id)}
      />

      <Dialog
        open={Boolean(previewJob)}
        onOpenChange={(open) => {
          if (open) return;
          setPreviewId(null);
          if (compareBack) {
            setComparing(compareBack);
            setCompareBack(null);
          }
        }}
      >
        <DialogContent className="max-h-[92vh] lg:max-w-4xl overflow-y-auto p-3 sm:p-4">
          <DialogTitle className="ui-label truncate px-1 pr-12 font-semibold">
            {previewJob?.garmentName ?? "Try-on result"}
          </DialogTitle>
          {previewJob?.resultSrc ? (
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-3">
                <div className="relative overflow-hidden rounded-[1.25rem] bg-secondary">
                  <img
                    src={previewJob.resultSrc}
                    alt={previewJob.garmentName ?? "Try-on result"}
                    className="max-h-[68vh] w-full object-contain"
                  />
                  {previewJob.detailSrc ? (
                    <img
                      src={previewJob.detailSrc}
                      alt="Zoom-ins of your extras"
                      className="absolute left-3 top-3 h-[22%] max-w-[calc(100%-5rem)] rounded-xl object-cover object-left shadow-[0_8px_20px_-8px_rgb(0_0_0/0.5)] ring-2 ring-white"
                    />
                  ) : null}
                  {/* Save sits on the photo, as on the result cards. */}
                  <button
                    type="button"
                    onClick={() => saveJob(previewJob)}
                    disabled={toggleSaved.isPending}
                    aria-pressed={previewJob.is_saved}
                    aria-label={previewJob.is_saved ? "Saved" : "Save"}
                    className={`absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full backdrop-blur transition-transform active:scale-90 disabled:opacity-40 ${
                      previewJob.is_saved ? "bg-foreground text-background" : "bg-background/80 text-foreground"
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${previewJob.is_saved ? "fill-current" : ""}`} />
                  </button>
                </div>
                {/* The other actions, evenly spaced under the photo. */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Download", icon: Download, onClick: () => saveImage(previewJob.id) },
                    { label: "Remix", icon: Layers, onClick: () => startRemix(previewJob) },
                    {
                      label: askStylist.isPending ? "Opening…" : "Stylist",
                      icon: MessageCircle,
                      onClick: () => askStylist.mutate(previewJob.id),
                      disabled: askStylist.isPending,
                    },
                  ].map(({ label, icon: Icon, onClick, disabled }) => (
                    <button key={label} type="button" onClick={onClick} disabled={disabled} className={previewAction}>
                      <span className={previewIcon}>
                        <Icon className="h-4 w-4" />
                      </span>
                      {label}
                    </button>
                  ))}
                  <ShareDialog
                    title="Share this fit"
                    renderAvailable
                    initial={{ includeRender: true }}
                    onShare={(choice) => shareJob.mutate({ id: previewJob.id, ...choice })}
                  >
                    {(ask) => (
                      <button
                        type="button"
                        onClick={ask}
                        disabled={shareJob.isPending && shareJob.variables?.id === previewJob.id}
                        className={previewAction}
                      >
                        <span className={previewIcon}>
                          <Share2 className="h-4 w-4" />
                        </span>
                        {shareJob.isPending && shareJob.variables?.id === previewJob.id ? "Sharing…" : "Share"}
                      </button>
                    )}
                  </ShareDialog>
                  <ReportDrape onSend={(report) => reportDrape(previewJob.id, report)}>
                    {(ask) => (
                      <button type="button" onClick={ask} className={previewAction}>
                        <span className={previewIcon}>
                          <Flag className="h-4 w-4" />
                        </span>
                        Report
                      </button>
                    )}
                  </ReportDrape>
                  <ConfirmDelete
                    title="Delete this try-on?"
                    description="It goes from your try-ons and any share link stops working."
                    onConfirm={() => {
                      const id = previewJob.id;
                      setPreviewId(null);
                      setCompareBack(null);
                      dropResult(id);
                    }}
                  >
                    {(ask) => (
                      <button type="button" onClick={ask} className={`${previewAction} text-destructive`}>
                        <span className={previewIcon}>
                          <Trash2 className="h-4 w-4" />
                        </span>
                        Delete
                      </button>
                    )}
                  </ConfirmDelete>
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

/** The four actions under a result in its full-size view. */
const previewAction =
  "ui-label flex flex-col items-center gap-1.5 rounded-2xl py-1 text-[12px] transition-opacity disabled:opacity-40";
const previewIcon = "flex h-11 w-11 items-center justify-center rounded-full bg-secondary transition-colors hover:bg-sand";
