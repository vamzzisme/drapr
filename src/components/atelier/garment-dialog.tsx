import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  OCCASIONS,
  PENDING_PREFIX,
  SEASONS,
  isPendingId,
  pretty,
  stylistAdviceQuery,
  wardrobeQuery,
} from "@/lib/queries";
import { palettePairings } from "@/lib/colour-shades";
import { DUPLICATE_THRESHOLD, distance, fingerprint } from "@/lib/image-fingerprint";
import { getBgRemovalEnabled } from "@/lib/preferences";
import { extractLink } from "@/lib/utils";
import {
  addGarment,
  addGarmentBatch,
  editGarment,
  importGarmentLink,
  tagGarmentPhoto,
  tagOutfitPhoto,
} from "@/lib/wardrobe.functions";
import type { Garment } from "@/lib/wardrobe.server";

type Draft = {
  name: string;
  brand: string;
  colour: string;
  category: (typeof CATEGORIES)[number];
  season: (typeof SEASONS)[number];
  occasion: (typeof OCCASIONS)[number];
  fitFor: "men" | "women" | "unisex";
  notes: string;
  imageDataUrl: string | null;
  /** Optional shopping details - blank for pieces already owned. */
  sourceUrl: string;
  retailer: string;
  price: string;
  currency: string;
  size: string;
  acquisition: "owned" | "wishlist";
};

type GarmentPayload = {
  name: string;
  brand: string | null;
  colour: string | null;
  category: Draft["category"];
  season: Draft["season"];
  occasion: Draft["occasion"];
  fitFor: Draft["fitFor"];
  notes: string | null;
  imageDataUrl: string | null;
  sourceUrl?: string | null;
  retailer?: string | null;
  price?: number | null;
  currency?: string | null;
  size?: string | null;
  acquisition?: "owned" | "wishlist";
};

/**
 * The piece as it will look once saved, built locally so it can be shown the
 * moment the user taps save. The local photo stands in until the stored copy
 * and its thumbnail are ready.
 */
function previewGarment(payload: GarmentPayload, previous: Garment | null, id: string): Garment {
  const now = new Date().toISOString();
  const image = payload.imageDataUrl ?? null;
  return {
    closet_id: previous?.closet_id ?? "",
    created_at: previous?.created_at ?? now,
    updated_at: now,
    is_favourite: previous?.is_favourite ?? false,
    image_url: previous?.image_url ?? null,
    last_priced_at: previous?.last_priced_at ?? null,
    original_key: previous?.original_key ?? null,
    id,
    name: payload.name.trim(),
    brand: payload.brand,
    colour: payload.colour,
    category: payload.category,
    season: payload.season,
    occasion: payload.occasion,
    fit_for: payload.fitFor,
    notes: payload.notes,
    source_url: payload.sourceUrl ?? null,
    retailer: payload.retailer ?? null,
    price: payload.price ?? null,
    currency: payload.currency ?? null,
    size: payload.size ?? null,
    acquisition: payload.acquisition ?? "owned",
    imageSrc: image ?? previous?.imageSrc ?? null,
    thumbSrc: image ?? previous?.thumbSrc ?? null,
  };
}

const EMPTY: Draft = {
  name: "",
  brand: "",
  colour: "",
  category: "tops",
  season: "all_season",
  occasion: "casual",
  fitFor: "unisex",
  notes: "",
  imageDataUrl: null,
  sourceUrl: "",
  retailer: "",
  price: "",
  currency: "",
  size: "",
  acquisition: "owned",
};

function selectClass() {
  return "h-10 w-full border border-input bg-background px-3 text-sm capitalize outline-none focus-visible:border-foreground";
}

export function GarmentDialog({
  open,
  onOpenChange,
  garment,
  sharedLink,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  garment?: Garment | null;
  /** A product link shared into Drapr; imported as soon as the dialog opens. */
  sharedLink?: string | null;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [needsPhoto, setNeedsPhoto] = useState(false);
  /** The photo last run through "Tag it for me", so the same image is never re-read. */
  const [taggedSource, setTaggedSource] = useState<string | null>(null);
  const [link, setLink] = useState("");
  /** A wardrobe piece whose photo looks like the one being added. */
  const [twin, setTwin] = useState<Garment | null>(null);
  const [checking, setChecking] = useState(false);
  const [ignoreTwin, setIgnoreTwin] = useState(false);
  /** Pieces read out of a full-look reference photo, before they are filed. */
  const [look, setLook] = useState<Array<Draft & { picked: boolean }>>([]);
  const queryClient = useQueryClient();
  const wardrobe = useQuery(wardrobeQuery);
  const advice = useQuery({ ...stylistAdviceQuery, enabled: open && Boolean(garment) });
  const palette = advice.data?.advice.palette.length
    ? advice.data.advice.palette
    : (advice.data?.advice.complexion?.flatter ?? []);
  const pairings = garment ? palettePairings(garment.category, garment.colour, palette) : [];

  useEffect(() => {
    if (!open) return;
    setLink("");
    setLook([]);
    setTwin(null);
    setIgnoreTwin(false);
    setNeedsPhoto(false);
    setTaggedSource(null);
    setDraft(
      garment
        ? {
            name: garment.name,
            brand: garment.brand ?? "",
            colour: garment.colour ?? "",
            category: garment.category,
            season: garment.season,
            occasion: garment.occasion,
            fitFor: (garment.fit_for as Draft["fitFor"]) ?? "unisex",
            notes: garment.notes ?? "",
            imageDataUrl: null,
            sourceUrl: garment.source_url ?? "",
            retailer: garment.retailer ?? "",
            price: garment.price != null ? String(garment.price) : "",
            currency: garment.currency ?? "",
            size: garment.size ?? "",
            acquisition: garment.acquisition === "wishlist" ? "wishlist" : "owned",
          }
        : EMPTY,
    );
  }, [open, garment]);

  // Compare the staged photo against every garment already on the rail, so the
  // same shot never gets filed twice by accident.
  useEffect(() => {
    const source = draft.imageDataUrl;
    if (!open || !source) {
      setTwin(null);
      return;
    }
    let cancelled = false;
    setChecking(true);
    setIgnoreTwin(false);

    void (async () => {
      const hash = await fingerprint(source);
      if (cancelled) return;
      if (!hash) {
        setTwin(null);
        setChecking(false);
        return;
      }
      let match: Garment | null = null;
      for (const piece of wardrobe.data?.garments ?? []) {
        if (garment && piece.id === garment.id) continue;
        if (!piece.imageSrc) continue;
        const other = await fingerprint(piece.imageSrc);
        if (cancelled) return;
        if (other && distance(hash, other) <= DUPLICATE_THRESHOLD) {
          match = piece;
          break;
        }
      }
      if (cancelled) return;
      setTwin(match);
      setChecking(false);
    })();

    return () => {
      cancelled = true;
      setChecking(false);
    };
  }, [open, draft.imageDataUrl, wardrobe.data, garment]);

  const blockedByTwin = Boolean(twin) && !ignoreTwin;

  /** Swaps one piece in the wardrobe cache (or drops it when `next` is null). */
  function replaceInCache(id: string, next: Garment | null) {
    queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
      old
        ? {
            ...old,
            garments: next
              ? old.garments.map((item) => (item.id === id ? next : item))
              : old.garments.filter((item) => item.id !== id),
          }
        : old,
    );
  }

  /** Refetch only once nothing else is mid-upload, so other pending pieces don't vanish. */
  function settleWardrobe() {
    const garments = queryClient.getQueryData(wardrobeQuery.queryKey)?.garments ?? [];
    if (!garments.some((item) => isPendingId(item.id))) {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
    }
  }

  // Optimistic: the dialog closes and the piece shows at once, from the local
  // photo; the upload, thumbnail and save finish in the background.
  const save = useMutation({
    mutationFn: (input: { payload: GarmentPayload; editingId: string | null; tempId: string }) =>
      input.editingId
        ? editGarment({ data: { ...input.payload, id: input.editingId } })
        : addGarment({ data: input.payload }),
    onMutate: async ({ payload, editingId, tempId }) => {
      await queryClient.cancelQueries({ queryKey: wardrobeQuery.queryKey });
      const previous = editingId
        ? (queryClient.getQueryData(wardrobeQuery.queryKey)?.garments.find((item) => item.id === editingId) ?? null)
        : null;
      const optimistic = previewGarment(payload, previous, editingId ?? tempId);
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old
          ? {
              ...old,
              garments: editingId
                ? old.garments.map((item) => (item.id === editingId ? optimistic : item))
                : [optimistic, ...old.garments],
            }
          : old,
      );
      onOpenChange(false);
      return { previous };
    },
    onSuccess: (saved, { editingId, tempId }) => {
      replaceInCache(editingId ?? tempId, saved);
      settleWardrobe();
      toast.success(editingId ? "Piece updated" : "Piece added to the wardrobe");
    },
    onError: (error: Error, variables, context) => {
      // Put things back, and keep what was typed one tap away.
      replaceInCache(variables.editingId ?? variables.tempId, context?.previous ?? null);
      toast.error(error.message, {
        duration: 10_000,
        action: { label: "Retry", onClick: () => save.mutate(variables) },
      });
    },
  });

  function submit() {
    save.mutate({
      payload: {
        name: draft.name,
        brand: draft.brand || null,
        colour: draft.colour || null,
        category: draft.category,
        season: draft.season,
        occasion: draft.occasion,
        fitFor: draft.fitFor,
        notes: draft.notes || null,
        imageDataUrl: draft.imageDataUrl,
        sourceUrl: draft.sourceUrl || null,
        retailer: draft.retailer || null,
        price: draft.price ? Number(draft.price) : null,
        currency: draft.currency || null,
        size: draft.size || null,
        acquisition: draft.acquisition,
      },
      editingId: garment?.id ?? null,
      tempId: `${PENDING_PREFIX}${crypto.randomUUID()}`,
    });
  }

  const autoTag = useMutation({
    mutationFn: async () => {
      // A fresh upload is sent as-is; a saved piece's stored photo is read on the server.
      if (draft.imageDataUrl) return tagGarmentPhoto({ data: { imageDataUrl: draft.imageDataUrl } });
      if (!garment?.imageSrc) throw new Error("Add a photo of the piece first");
      return tagGarmentPhoto({ data: { garmentId: garment.id } });
    },
    onSuccess: (tags) => {
      setTaggedSource(preview);
      setDraft((prev) => ({
        ...prev,
        name: tags.name,
        brand: tags.brand ?? prev.brand,
        colour: tags.colour ?? prev.colour,
        category: tags.category,
        season: tags.season,
        occasion: tags.occasion,
        fitFor: tags.fitFor,
        notes: tags.notes ?? prev.notes,
      }));
      toast.success("Tagged. Fix anything that's off.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const preview = draft.imageDataUrl ?? garment?.imageSrc ?? null;
  // Name, colour and notes are what the tagger fills; once all three are there it has nothing to add.
  const alreadyTagged =
    taggedSource === preview ||
    Boolean(draft.name.trim() && draft.colour.trim() && draft.notes.trim());

  const [lookStage, setLookStage] = useState("Reading the look…");
  const tagLook = useMutation({
    mutationFn: async () => {
      const photo = draft.imageDataUrl;
      if (!photo) throw new Error("Add the reference photo first");
      setLookStage("Reading the look…");
      const pieces = await tagOutfitPhoto({ data: { imageDataUrl: photo } });
      // Give every piece its own picture instead of the whole photo.
      setLookStage("Cutting out each piece…");
      const images = await import("@/lib/background-removal")
        .then(({ cutPieces }) => cutPieces(photo, pieces, getBgRemovalEnabled()))
        .catch(() => pieces.map(() => photo));
      return pieces.map((piece, index) => ({ ...piece, image: images[index] ?? photo }));
    },
    onSuccess: (pieces) => {
      setLook(
        pieces.map((tags) => ({
          ...EMPTY,
          name: tags.name,
          brand: tags.brand ?? "",
          colour: tags.colour ?? "",
          category: tags.category,
          season: tags.season,
          occasion: tags.occasion,
          fitFor: tags.fitFor,
          notes: tags.notes ?? "",
          imageDataUrl: tags.image,
          picked: true,
        })),
      );
      toast.success(`Found ${pieces.length} pieces. Untick anything you don't own.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // Same optimistic pattern as `save`, for every piece read from an outfit photo.
  const saveLook = useMutation({
    mutationFn: (input: { pieces: GarmentPayload[]; tempIds: string[] }) =>
      addGarmentBatch({ data: { pieces: input.pieces } }),
    onMutate: async ({ pieces, tempIds }) => {
      await queryClient.cancelQueries({ queryKey: wardrobeQuery.queryKey });
      const previews = pieces.map((piece, index) => previewGarment(piece, null, tempIds[index]!));
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old ? { ...old, garments: [...previews, ...old.garments] } : old,
      );
      onOpenChange(false);
    },
    onSuccess: (saved, { tempIds }) => {
      const pending = new Set(tempIds);
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old
          ? { ...old, garments: [...saved, ...old.garments.filter((item) => !pending.has(item.id))] }
          : old,
      );
      settleWardrobe();
      toast.success(`${saved.length} pieces added to the wardrobe`);
    },
    onError: (error: Error, variables) => {
      const pending = new Set(variables.tempIds);
      queryClient.setQueryData(wardrobeQuery.queryKey, (old) =>
        old ? { ...old, garments: old.garments.filter((item) => !pending.has(item.id)) } : old,
      );
      toast.error(error.message, {
        duration: 10_000,
        action: { label: "Retry", onClick: () => saveLook.mutate(variables) },
      });
    },
  });

  function submitLook() {
    const picked = look.filter((piece) => piece.picked);
    if (picked.length === 0) {
      toast.error("Pick at least one piece");
      return;
    }
    saveLook.mutate({
      pieces: picked.map(({ picked: _picked, ...piece }) => ({
        name: piece.name,
        brand: piece.brand || null,
        colour: piece.colour || null,
        category: piece.category,
        season: piece.season,
        occasion: piece.occasion,
        fitFor: piece.fitFor,
        notes: piece.notes || null,
        imageDataUrl: piece.imageDataUrl,
      })),
      tempIds: picked.map(() => `${PENDING_PREFIX}${crypto.randomUUID()}`),
    });
  }

  const importLink = useMutation({
    mutationFn: async (url: string) => importGarmentLink({ data: { url } }),
    onSuccess: ({ imageDataUrl, imageError, tags, sourceUrl, commerce }) => {
      // Everything except the photo still came back, so keep it and let the
      // wearer supply the one missing piece rather than losing the import.
      setNeedsPhoto(!imageDataUrl);
      setDraft((prev) => ({
        ...prev,
        imageDataUrl: imageDataUrl ?? prev.imageDataUrl,
        name: tags.name,
        brand: tags.brand ?? prev.brand,
        colour: tags.colour ?? prev.colour,
        category: tags.category,
        season: tags.season,
        occasion: tags.occasion,
        fitFor: tags.fitFor,
        notes: tags.notes ?? prev.notes,
        sourceUrl,
        retailer: commerce.retailer ?? prev.retailer,
        price: commerce.price != null ? String(commerce.price) : prev.price,
        currency: commerce.currency ?? prev.currency,
        size: commerce.size ?? prev.size,
        acquisition: "wishlist",
      }));
      if (imageDataUrl) {
        toast.success("Imported. Fix anything that's off.");
        setLink("");
      } else {
        toast.info(imageError ?? "Add the photo and the rest is ready");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message);
      setLink("");
    },
  });

  // Runs after the reset effect above, so the shared link survives it.
  const importShared = importLink.mutate;
  useEffect(() => {
    if (!open || garment || !sharedLink) return;
    setLink(sharedLink);
    importShared(sharedLink);
  }, [open, garment, sharedLink, importShared]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:w-full sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="display text-display-sm">
            {garment ? "Edit piece" : "New piece"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-6 sm:grid-cols-[240px_1fr]">
          <div className="mx-auto w-full max-w-[240px] space-y-4 sm:mx-0 sm:max-w-none">
            {garment ? null : (
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-product-link">Product link</Label>
                <Input
                  id="piece-product-link"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  onPaste={(event) => {
                    // A shared message ("Look what I found… https://…") imports straight away.
                    const pasted = extractLink(event.clipboardData.getData("text"));
                    if (!pasted || importLink.isPending) return;
                    event.preventDefault();
                    setLink(pasted);
                    importLink.mutate(pasted);
                  }}
                  placeholder="Paste a product link or shared message"
                  inputMode="url"
                />
                <button
                  type="button"
                  disabled={!extractLink(link) || importLink.isPending}
                  onClick={() => {
                    const url = extractLink(link);
                    if (url) importLink.mutate(url);
                  }}
                  className="micro w-full border border-foreground px-4 py-2.5 ink-fill disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent"
                >
                  {importLink.isPending ? "Fetching the piece…" : "Import from link"}
                </button>
              </div>
            )}

            <ImageField
              value={preview}
              onChange={(value) => setDraft((prev) => ({ ...prev, imageDataUrl: value }))}
              label="Garment photo"
              enableCutout
              acceptPaste={open}
            />
            {needsPhoto && !preview ? (
              <p className="micro -mt-2 text-muted-foreground">
                This shop won't share its photo. Paste a screenshot (⌘V) or add one, and we've filled in the rest.
              </p>
            ) : null}

            <button
              type="button"
              disabled={!preview || alreadyTagged || autoTag.isPending}
              onClick={() => autoTag.mutate()}
              className="micro -mt-2 w-full border border-foreground px-4 py-2.5 ink-fill disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent"
            >
              {autoTag.isPending ? "Reading the piece…" : alreadyTagged ? "Tagged" : "Tag it for me"}
            </button>

            {garment ? null : (
              <button
                type="button"
                disabled={!draft.imageDataUrl || tagLook.isPending}
                onClick={() => tagLook.mutate()}
                className="micro -mt-2 w-full border border-border px-4 py-2.5 transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:border-border"
              >
                {tagLook.isPending ? lookStage : "Whole outfit in this photo"}
              </button>
            )}
          </div>

          <div className="space-y-4">
            {checking ? (
              <p className="micro text-muted-foreground">Checking if you already have this…</p>
            ) : null}
            {twin ? (
              <div className="border border-destructive p-4">
                <p className="micro text-destructive">Already in your wardrobe</p>
                <p className="copy-sm mt-2 text-muted-foreground">
                  This photo matches “{twin.name}”{twin.brand ? ` by ${twin.brand}` : ""}. Add it anyway and you'll have it twice.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="micro border border-foreground px-4 py-2 ink-fill"
                  >
                    Keep the one I have
                  </button>
                  {ignoreTwin ? null : (
                    <button
                      type="button"
                      onClick={() => setIgnoreTwin(true)}
                      className="micro border border-border px-4 py-2 transition-colors hover:border-foreground"
                    >
                      It's a different piece
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {look.length ? (
              <div className="border border-foreground p-4">
                <p className="micro">Found in this photo</p>
                <ul className="mt-3 divide-y divide-border">
                  {look.map((piece, index) => (
                    <li key={`${piece.name}-${index}`} className="flex items-start gap-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={piece.picked}
                        onChange={(event) =>
                          setLook((prev) =>
                            prev.map((row, i) =>
                              i === index ? { ...row, picked: event.target.checked } : row,
                            ),
                          )
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-[currentColor]"
                        aria-label={`Keep ${piece.name}`}
                      />
                      {piece.imageDataUrl ? (
                        <img
                          src={piece.imageDataUrl}
                          alt=""
                          className="h-12 w-10 shrink-0 bg-secondary object-contain"
                        />
                      ) : null}
                      <Input
                        value={piece.name}
                        onChange={(event) =>
                          setLook((prev) =>
                            prev.map((row, i) =>
                              i === index ? { ...row, name: event.target.value } : row,
                            ),
                          )
                        }
                        className="h-8"
                      />
                      <span className="micro mt-2 w-20 shrink-0 text-right capitalize text-muted-foreground">
                        {pretty(piece.category)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={submitLook}
                    className="micro bg-foreground px-4 py-2.5 text-background ink-fill ink-fill-invert disabled:opacity-40"
                  >
                    {`Add ${look.filter((piece) => piece.picked).length} pieces`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLook([])}
                    className="micro border border-border px-4 py-2.5 transition-colors hover:border-foreground"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="micro" htmlFor="piece-name">Name</Label>
              <Input
                id="piece-name"
                value={draft.name}
                onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Oversized wool blazer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-brand">Brand</Label>
                <Input
                  id="piece-brand"
                  value={draft.brand}
                  onChange={(event) => setDraft((prev) => ({ ...prev, brand: event.target.value }))}
                  placeholder="e.g. Uniqlo"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-colour">Colour</Label>
                <Input
                  id="piece-colour"
                  value={draft.colour}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, colour: event.target.value }))
                  }
                  placeholder="Charcoal"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-category">Category</Label>
                <select
                  id="piece-category"
                  className={selectClass()}
                  value={draft.category}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      category: event.target.value as Draft["category"],
                    }))
                  }
                >
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {pretty(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-season">Season</Label>
                <select
                  id="piece-season"
                  className={selectClass()}
                  value={draft.season}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, season: event.target.value as Draft["season"] }))
                  }
                >
                  {SEASONS.map((value) => (
                    <option key={value} value={value}>
                      {pretty(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-occasion">Occasion</Label>
                <select
                  id="piece-occasion"
                  className={selectClass()}
                  value={draft.occasion}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      occasion: event.target.value as Draft["occasion"],
                    }))
                  }
                >
                  {OCCASIONS.map((value) => (
                    <option key={value} value={value}>
                      {pretty(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="piece-fit-for">Made for</Label>
                <select
                  id="piece-fit-for"
                  className={selectClass()}
                  value={draft.fitFor}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, fitFor: event.target.value as Draft["fitFor"] }))
                  }
                >
                  <option value="unisex">Anyone</option>
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="micro" htmlFor="piece-notes">Notes</Label>
              <Textarea
                id="piece-notes"
                rows={2}
                value={draft.notes}
                onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
                placeholder="Fits big, wear with the tapered trousers"
              />
            </div>

            {/* Own it or want it, then the optional shop details folded away. */}
            <div className="border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="micro text-muted-foreground">Do you own it?</p>
                <div className="flex">
                  {(["owned", "wishlist"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, acquisition: value }))}
                      aria-pressed={draft.acquisition === value}
                      className={`micro border px-3 py-1.5 capitalize transition-colors ${
                        draft.acquisition === value
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:bg-secondary"
                      }`}
                    >
                      {value === "owned" ? "I own it" : "Wishlist"}
                    </button>
                  ))}
                </div>
              </div>

              <details
                className="group mt-4"
                open={Boolean(draft.sourceUrl || draft.price || draft.retailer) || undefined}
              >
                <summary className="micro flex cursor-pointer list-none items-center justify-between text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                  Shop details (optional)
                  <span aria-hidden className="transition-transform group-open:rotate-45">+</span>
                </summary>
              <div className="mt-3 space-y-4">
                <div className="space-y-1.5">
                  <Label className="micro" htmlFor="piece-product-link-2">Product link</Label>
                  <Input
                    id="piece-product-link-2"
                    value={draft.sourceUrl}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, sourceUrl: event.target.value }))
                    }
                    placeholder="Where you found it"
                    inputMode="url"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                  <div className="space-y-1.5 col-span-2">
                    <Label className="micro" htmlFor="piece-retailer">Retailer</Label>
                    <Input
                      id="piece-retailer"
                      value={draft.retailer}
                      onChange={(event) =>
                        setDraft((prev) => ({ ...prev, retailer: event.target.value }))
                      }
                      placeholder="e.g. Myntra"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="micro" htmlFor="piece-price">Price</Label>
                    <Input
                      id="piece-price"
                      value={draft.price}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          price: event.target.value.replace(/[^\d.]/g, ""),
                        }))
                      }
                      placeholder="e.g. 1999"
                      inputMode="decimal"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="micro" htmlFor="piece-currency">Currency</Label>
                    <Input
                      id="piece-currency"
                      value={draft.currency}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          currency: event.target.value.toUpperCase().slice(0, 3),
                        }))
                      }
                      placeholder="INR"
                    />
                  </div>
                </div>
                <div className="space-y-1.5 w-1/2 sm:w-1/3">
                  <Label className="micro" htmlFor="piece-size">Size</Label>
                  <Input
                    id="piece-size"
                    value={draft.size}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, size: event.target.value }))
                    }
                    placeholder="M"
                  />
                </div>
              </div>
              </details>
            </div>
          </div>
        </div>

        {pairings.length ? (
          <div className="border-t border-border pt-4">
            <p className="micro text-muted-foreground">Goes well with</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {pairings.map((pair) => (
                <li key={pair.label}>
                  <a
                    href={pair.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="micro inline-flex items-center gap-2 border border-border px-3 py-1.5 capitalize hover:border-foreground"
                  >
                    {pair.hex ? (
                      <span
                        aria-hidden
                        className="h-3 w-3 shrink-0 rounded-full border border-border"
                        style={{ background: pair.hex }}
                      />
                    ) : null}
                    {pair.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Pinned to the bottom so saving never needs a scroll. */}
        <DialogFooter className="sticky bottom-0 z-10 -mx-5 -mb-5 flex-row gap-2 border-t border-border bg-background px-5 py-3 sm:-mx-6 sm:-mb-6 sm:px-6">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="micro border border-border px-5 py-3 transition-colors hover:border-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!draft.name.trim() || blockedByTwin}
            onClick={submit}
            className="micro flex-1 bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:flex-none"
          >
            {blockedByTwin ? "Duplicate photo" : garment ? "Save changes" : "Add piece"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
