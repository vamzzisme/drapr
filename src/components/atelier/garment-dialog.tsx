import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import { PhotoTips } from "@/components/atelier/photo-tips";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { COST } from "@/lib/allowance";
import { guessLength, lengthChoices, PIECE_LENGTHS, type PieceLength } from "@/lib/piece-length";
import { palettePairings } from "@/lib/colour-shades";
import { DUPLICATE_THRESHOLD, distance, fingerprint } from "@/lib/image-fingerprint";
import { getBgRemovalEnabled } from "@/lib/preferences";
import { extractLink } from "@/lib/utils";
import {
  addGarment,
  addGarmentBatch,
  completePiece,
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
    cutout_key: previous?.cutout_key ?? null,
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
  return "capitalize";
}

/**
 * A filled field: a small muted label inside the box and the value large
 * under it, so what you typed leads, not the label. The inner control is
 * styled by `.field` in styles.css.
 */
/** One piece found in a multi-piece photo: keep it or not, its name, and its own tags. */
function LookPieceRow({
  index,
  piece,
  onChange,
}: {
  index: number;
  piece: Draft & { picked: boolean };
  onChange: (patch: Partial<Draft & { picked: boolean }>) => void;
}) {
  const id = (field: string) => `look-${index}-${field}`;
  return (
    <li className={`rounded-2xl bg-card p-3 transition-opacity ${piece.picked ? "" : "opacity-55"}`}>
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={piece.picked}
          onChange={(event) => onChange({ picked: event.target.checked })}
          className="h-4 w-4 shrink-0 accent-[currentColor]"
          aria-label={`Keep ${piece.name}`}
        />
        {piece.imageDataUrl ? (
          <img src={piece.imageDataUrl} alt="" className="h-16 w-12 shrink-0 rounded-lg bg-secondary object-contain" />
        ) : null}
        <div className="min-w-0 flex-1">
          <Input
            value={piece.name}
            onChange={(event) => onChange({ name: event.target.value })}
            aria-label={`Name of piece ${index + 1}`}
            className="h-9"
          />
          <p className="micro mt-1.5 truncate text-muted-foreground">
            {[pretty(piece.category), piece.colour].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <details className="group mt-2">
        <summary className="ui-label inline-flex cursor-pointer list-none items-center gap-1 rounded-full bg-secondary px-3 py-1.5 [&::-webkit-details-marker]:hidden">
          Tags <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Field id={id("brand")} label="Brand">
            <Input id={id("brand")} value={piece.brand} onChange={(event) => onChange({ brand: event.target.value })} />
          </Field>
          <Field id={id("colour")} label="Colour">
            <Input id={id("colour")} value={piece.colour} onChange={(event) => onChange({ colour: event.target.value })} />
          </Field>
          <Field id={id("category")} label="Category" select>
            <select
              id={id("category")}
              className={selectClass()}
              value={piece.category}
              onChange={(event) => onChange({ category: event.target.value as Draft["category"] })}
            >
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {pretty(value)}
                </option>
              ))}
            </select>
          </Field>
          <Field id={id("season")} label="Season" select>
            <select
              id={id("season")}
              className={selectClass()}
              value={piece.season}
              onChange={(event) => onChange({ season: event.target.value as Draft["season"] })}
            >
              {SEASONS.map((value) => (
                <option key={value} value={value}>
                  {pretty(value)}
                </option>
              ))}
            </select>
          </Field>
          <Field id={id("occasion")} label="Occasion" select>
            <select
              id={id("occasion")}
              className={selectClass()}
              value={piece.occasion}
              onChange={(event) => onChange({ occasion: event.target.value as Draft["occasion"] })}
            >
              {OCCASIONS.map((value) => (
                <option key={value} value={value}>
                  {pretty(value)}
                </option>
              ))}
            </select>
          </Field>
          <Field id={id("fit-for")} label="Made for" select>
            <select
              id={id("fit-for")}
              className={selectClass()}
              value={piece.fitFor}
              onChange={(event) => onChange({ fitFor: event.target.value as Draft["fitFor"] })}
            >
              <option value="unisex">Anyone</option>
              <option value="men">Men</option>
              <option value="women">Women</option>
            </select>
          </Field>
          <Field id={id("notes")} label="Notes" className="col-span-2">
            <Textarea id={id("notes")} rows={2} value={piece.notes} onChange={(event) => onChange({ notes: event.target.value })} />
          </Field>
        </div>
      </details>
    </li>
  );
}

/** Splits pieces into batches whose photos add up to at most `limit` characters. */
function bySize<T extends { imageDataUrl?: string | null }>(items: T[], limit: number): T[][] {
  const out: T[][] = [];
  let size = 0;
  for (const item of items) {
    const length = item.imageDataUrl?.length ?? 0;
    const last = out.at(-1);
    if (last && size + length <= limit) {
      last.push(item);
      size += length;
    } else {
      out.push([item]);
      size = length;
    }
  }
  return out;
}

/** Plain crops of each piece's box (0-1000 of the photo), for when the cut-out step can't run. */
async function boxCrops(photo: string, pieces: Array<{ box: [number, number, number, number] | null }>): Promise<string[]> {
  const image = new Image();
  image.src = photo;
  await image.decode();
  return pieces.map(({ box }) => {
    if (!box) return photo;
    const [y0, x0, y1, x1] = box;
    const left = (x0 / 1000) * image.naturalWidth;
    const top = (y0 / 1000) * image.naturalHeight;
    const width = Math.max(1, ((x1 - x0) / 1000) * image.naturalWidth);
    const height = Math.max(1, ((y1 - y0) / 1000) * image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    canvas.getContext("2d")!.drawImage(image, left, top, width, height, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.9);
  });
}

function Field({
  id,
  label,
  className = "",
  select = false,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  select?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} className={`field relative block ${className}`}>
      <span className="block text-[11px] font-medium leading-none text-muted-foreground">
        {label}
      </span>
      {children}
      {select ? (
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute bottom-3.5 right-3.5 h-4 w-4 text-muted-foreground"
        />
      ) : null}
    </label>
  );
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
        ? (queryClient
            .getQueryData(wardrobeQuery.queryKey)
            ?.garments.find((item) => item.id === editingId) ?? null)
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
      if (draft.imageDataUrl)
        return tagGarmentPhoto({ data: { imageDataUrl: draft.imageDataUrl } });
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

  // The piece redrawn whole and laid flat, held for a side-by-side check before it replaces the photo.
  const [completed, setCompleted] = useState<string | null>(null);
  useEffect(() => setCompleted(null), [open, preview]);
  // Sleeve or leg length, guessed from the name, so it doesn't draw full sleeves on a half-sleeve shirt.
  const [length, setLength] = useState<PieceLength | null>(null);
  const lengths = lengthChoices(draft.category);
  const pickedLength = length && lengths.includes(length) ? length : guessLength(draft.name, draft.category);
  const complete = useMutation({
    mutationFn: () =>
      completePiece({
        data: {
          ...(draft.imageDataUrl ? { imageDataUrl: draft.imageDataUrl } : { garmentId: garment?.id }),
          name: draft.name,
          category: draft.category,
          ...(pickedLength ? { length: pickedLength } : {}),
        },
      }),
    onSuccess: (result) => setCompleted(result.imageDataUrl),
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["allowance"] }),
  });
  // Name, colour and notes are what the tagger fills; once all three are there it has nothing to add.
  const alreadyTagged =
    taggedSource === preview ||
    Boolean(draft.name.trim() && draft.colour.trim() && draft.notes.trim());

  const [lookStage, setLookStage] = useState("Finding each piece…");
  const tagLook = useMutation({
    mutationFn: async () => {
      const photo = draft.imageDataUrl;
      if (!photo) throw new Error("Add the reference photo first");
      setLookStage("Finding each piece…");
      const pieces = await tagOutfitPhoto({ data: { imageDataUrl: photo } });
      // Give every piece its own picture instead of the whole photo.
      setLookStage("Cutting out each piece…");
      const images = await import("@/lib/background-removal")
        .then(({ cutPieces }) => cutPieces(photo, pieces, getBgRemovalEnabled()))
        .catch((error) => {
          // Never hand every piece the whole photo: crop each to its box at least.
          console.warn("[cut-pieces]", error);
          return boxCrops(photo, pieces);
        });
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

  /**
   * Several photos at once, one piece each: every photo is shrunk, cut out
   * (when that's on) and tagged in turn, then listed for review like a whole
   * outfit, and saved together with the same "Add N pieces" button.
   */
  const tagMany = useMutation({
    mutationFn: async (files: File[]) => {
      const { fileToCompressedDataUrl } = await import("@/lib/image-compress");
      const rows: Array<Draft & { picked: boolean }> = [];
      for (const [index, file] of files.entries()) {
        setLookStage(`Reading ${index + 1} of ${files.length}…`);
        try {
          let image = await fileToCompressedDataUrl(file);
          if (getBgRemovalEnabled()) {
            image = await import("@/lib/background-removal")
              .then(({ removeBackground }) => removeBackground(image))
              .catch(() => image);
          }
          const tags = await tagGarmentPhoto({ data: { imageDataUrl: image } });
          rows.push({
            ...EMPTY,
            name: tags.name,
            brand: tags.brand ?? "",
            colour: tags.colour ?? "",
            category: tags.category,
            season: tags.season,
            occasion: tags.occasion,
            fitFor: tags.fitFor,
            notes: tags.notes ?? "",
            imageDataUrl: image,
            picked: true,
          });
        } catch (error) {
          toast.error(`${file.name}: ${error instanceof Error ? error.message : "couldn't read it"}`);
        }
      }
      return rows;
    },
    onSuccess: (rows) => {
      setLook(rows);
      if (rows.length) toast.success(`Tagged ${rows.length} pieces. Untick anything you don't want.`);
    },
  });

  // Same optimistic pattern as `save`, for every piece read from an outfit photo.
  const saveLook = useMutation({
    // Vercel refuses request bodies over 4.5 MB ("Request Entity Too Large"),
    // so photos go up in batches of about 3 MB, one after another.
    mutationFn: async (input: { pieces: GarmentPayload[]; tempIds: string[] }) => {
      const saved: Awaited<ReturnType<typeof addGarmentBatch>> = [];
      for (const chunk of bySize(input.pieces, 3_000_000)) {
        saved.push(...(await addGarmentBatch({ data: { pieces: chunk } })));
      }
      return saved;
    },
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
          ? {
              ...old,
              garments: [...saved, ...old.garments.filter((item) => !pending.has(item.id))],
            }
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
      <DialogContent className="max-h-[92vh] overflow-y-auto p-5 lg:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="display text-display-xs">
            {garment ? "Edit piece" : "New piece"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-6 sm:grid-cols-[240px_1fr]">
          <div className="w-full space-y-3">
            {garment ? null : (
              <div className="relative">
                <Field id="piece-product-link" label="Product link" className="pr-24">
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
                    placeholder="Paste a link"
                    inputMode="url"
                  />
                </Field>
                {/* Sits on the field, outside the <label> so a tap on it never focuses the input. */}
                <button
                  type="button"
                  disabled={!extractLink(link) || importLink.isPending}
                  onClick={() => {
                    const url = extractLink(link);
                    if (url) importLink.mutate(url);
                  }}
                  className="ui-label absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-foreground px-4 py-2.5 text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-25"
                >
                  {importLink.isPending ? "Fetching…" : "Import"}
                </button>
              </div>
            )}

            <div className="mx-auto max-w-[220px] sm:max-w-none">
              <ImageField
                value={preview}
                onChange={(value) => setDraft((prev) => ({ ...prev, imageDataUrl: value }))}
                label="Garment photo"
                acceptPaste={open}
              />
            </div>
            {preview ? null : <PhotoTips kind="piece" />}
            {preview && !completed && lengths.length ? (
              <div className="flex flex-wrap justify-center gap-1.5" role="radiogroup" aria-label="Length">
                {lengths.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={pickedLength === key}
                    onClick={() => setLength(key)}
                    className={`ui-label rounded-full px-3 py-1.5 transition-colors ${pickedLength === key ? "bg-foreground text-background" : "bg-secondary hover:bg-sand"}`}
                  >
                    {PIECE_LENGTHS[key][0]}
                  </button>
                ))}
              </div>
            ) : null}
            {preview && !completed ? (
              <button
                type="button"
                onClick={() => complete.mutate()}
                disabled={complete.isPending}
                className="ui-label flex w-full items-center justify-center rounded-full bg-secondary px-4 py-3 transition-colors hover:bg-sand disabled:opacity-40"
              >
                {complete.isPending ? "Completing…" : `Complete this piece (${COST.complete} units)`}
              </button>
            ) : null}
            {preview && completed ? (
              <div className="space-y-3 rounded-2xl bg-secondary/60 p-3">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["Your photo", preview],
                    ["Completed", completed],
                  ].map(([label, src]) => (
                    <figure key={label} className="space-y-1">
                      <img src={src} alt={label} className="aspect-[3/4] w-full rounded-xl bg-white object-contain" />
                      <figcaption className="micro text-center text-muted-foreground">{label}</figcaption>
                    </figure>
                  ))}
                </div>
                <p className="copy-sm text-muted-foreground">Anything your photo didn't show is the AI's guess. Check it matches.</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCompleted(null)}
                    className="ui-label flex-1 rounded-full bg-card px-4 py-2.5"
                  >
                    Keep mine
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, imageDataUrl: completed }))}
                    className="ui-label flex-1 rounded-full bg-foreground px-4 py-2.5 text-background"
                  >
                    Use completed
                  </button>
                </div>
              </div>
            ) : null}
            {garment || preview ? null : (
              <label className="ui-label flex w-full cursor-pointer items-center justify-center rounded-full bg-secondary px-4 py-3 transition-colors hover:bg-sand has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
                {tagMany.isPending ? lookStage : "Add several photos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={tagMany.isPending}
                  className="sr-only"
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []).slice(0, 12);
                    event.target.value = "";
                    if (files.length) tagMany.mutate(files);
                  }}
                />
              </label>
            )}
            {needsPhoto && !preview ? (
              <p className="copy-sm text-muted-foreground">
                This shop won't share its photo. Paste a screenshot (⌘V) or add one, and we've
                filled in the rest.
              </p>
            ) : null}

            {preview && alreadyTagged && !autoTag.isPending ? (
              <p className="copy-sm flex items-center justify-center gap-1.5 text-muted-foreground">
                <Check className="h-4 w-4" /> Tagged
              </p>
            ) : preview ? (
              <button
                type="button"
                disabled={alreadyTagged || autoTag.isPending}
                onClick={() => autoTag.mutate()}
                className="ui-label w-full rounded-full bg-foreground px-4 py-3 text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-30"
              >
                {autoTag.isPending
                  ? "Reading the piece…"
                  : alreadyTagged
                    ? "Tagged"
                    : "Tag it for me"}
              </button>
            ) : null}

            {garment || !draft.imageDataUrl ? null : (
              <button
                type="button"
                disabled={tagLook.isPending}
                onClick={() => tagLook.mutate()}
                className="ui-label w-full rounded-full bg-secondary px-4 py-3 transition-colors hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40"
              >
                {tagLook.isPending ? lookStage : "Several pieces in this photo"}
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {checking ? (
              <p className="micro text-muted-foreground">Checking if you already have this…</p>
            ) : null}
            {twin ? (
              <div className="rounded-[1.25rem] bg-destructive/10 p-4">
                <p className="ui-label font-semibold text-destructive">Already in your wardrobe</p>
                <p className="copy-sm mt-2 text-muted-foreground">
                  This photo matches “{twin.name}”{twin.brand ? ` by ${twin.brand}` : ""}. Add it
                  anyway and you'll have it twice.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="ui-label rounded-full bg-foreground px-4 py-2.5 text-background"
                  >
                    Keep the one I have
                  </button>
                  {ignoreTwin ? null : (
                    <button
                      type="button"
                      onClick={() => setIgnoreTwin(true)}
                      className="ui-label rounded-full bg-card px-4 py-2.5 transition-colors hover:bg-secondary"
                    >
                      It's a different piece
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {look.length ? (
              <div className="rounded-[1.25rem] bg-secondary p-4">
                <p className="ui-label font-semibold">{preview ? "Found in this photo" : "Your photos"}</p>
                <p className="copy-sm mt-1 text-muted-foreground">Each one is saved as its own piece. Tap Tags to fix anything that's off.</p>
                <ul className="mt-3 space-y-2">
                  {look.map((piece, index) => (
                    <LookPieceRow
                      key={index}
                      index={index}
                      piece={piece}
                      onChange={(patch) =>
                        setLook((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
                      }
                    />
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={submitLook}
                    className="ui-label rounded-full bg-foreground px-4 py-2.5 text-background disabled:opacity-40"
                  >
                    {`Add ${look.filter((piece) => piece.picked).length} pieces`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLook([])}
                    className="ui-label rounded-full bg-card px-4 py-2.5 transition-colors hover:bg-background"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ) : null}

            <Field id="piece-name" label="Name">
              <Input
                id="piece-name"
                value={draft.name}
                onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Oversized wool blazer"
              />
            </Field>

            <div className="grid grid-cols-2 gap-2.5">
              <Field id="piece-brand" label="Brand">
                <Input
                  id="piece-brand"
                  value={draft.brand}
                  onChange={(event) => setDraft((prev) => ({ ...prev, brand: event.target.value }))}
                  placeholder="e.g. Uniqlo"
                />
              </Field>
              <Field id="piece-colour" label="Colour">
                <Input
                  id="piece-colour"
                  value={draft.colour}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, colour: event.target.value }))
                  }
                  placeholder="Charcoal"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field id="piece-category" label="Category" select>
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
              </Field>
              <Field id="piece-season" label="Season" select>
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
              </Field>
              <Field id="piece-occasion" label="Occasion" select>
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
              </Field>
              <Field id="piece-fit-for" label="Made for" select>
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
              </Field>
            </div>

            <Field id="piece-notes" label="Notes">
              <Textarea
                id="piece-notes"
                rows={2}
                value={draft.notes}
                onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
                placeholder="Fits big, wear with the tapered trousers"
              />
            </Field>

            {/* Own it or want it, then the optional shop details folded away. */}
            <div className="pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="ui-label font-medium">Do you own it?</p>
                <div className="flex rounded-full bg-secondary p-1">
                  {(["owned", "wishlist"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, acquisition: value }))}
                      aria-pressed={draft.acquisition === value}
                      className={`ui-label rounded-full px-4 py-2 transition-colors ${
                        draft.acquisition === value
                          ? "bg-foreground text-background shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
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
                <summary className="ui-label flex cursor-pointer list-none items-center justify-between rounded-2xl bg-secondary/60 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                  Shop details (optional)
                  <span
                    aria-hidden
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-card text-muted-foreground transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <div className="mt-3 space-y-3">
                  <Field id="piece-product-link-2" label="Product link">
                    <Input
                      id="piece-product-link-2"
                      value={draft.sourceUrl}
                      onChange={(event) =>
                        setDraft((prev) => ({ ...prev, sourceUrl: event.target.value }))
                      }
                      placeholder="Where you found it"
                      inputMode="url"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <Field id="piece-retailer" label="Retailer" className="col-span-2">
                      <Input
                        id="piece-retailer"
                        value={draft.retailer}
                        onChange={(event) =>
                          setDraft((prev) => ({ ...prev, retailer: event.target.value }))
                        }
                        placeholder="e.g. Myntra"
                      />
                    </Field>
                    <Field id="piece-price" label="Price">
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
                    </Field>
                    <Field id="piece-currency" label="Currency">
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
                    </Field>
                  </div>
                  <Field id="piece-size" label="Size" className="w-1/2 sm:w-1/3">
                    <Input
                      id="piece-size"
                      value={draft.size}
                      onChange={(event) =>
                        setDraft((prev) => ({ ...prev, size: event.target.value }))
                      }
                      placeholder="M"
                    />
                  </Field>
                </div>
              </details>
            </div>
          </div>
        </div>

        {pairings.length ? (
          <div>
            <p className="ui-label font-medium">Goes well with</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {pairings.map((pair) => (
                <li key={pair.label}>
                  <a
                    href={pair.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="copy-sm inline-flex items-center gap-2 rounded-full bg-secondary py-1.5 pl-1.5 pr-3 capitalize transition-colors hover:bg-sand"
                  >
                    {pair.hex ? (
                      <span
                        aria-hidden
                        className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10"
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
        <DialogFooter className="sticky bottom-0 z-10 -mx-1 flex-row gap-2 bg-gradient-to-t from-background via-background to-background/0 px-1 pb-1 pt-4">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="micro rounded-full bg-secondary px-5 py-3.5 transition-colors hover:bg-sand"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!draft.name.trim() || blockedByTwin}
            onClick={submit}
            className="micro flex-1 rounded-full bg-foreground px-6 py-3.5 text-background shadow-[0_10px_24px_-12px_rgb(0_0_0/0.5)] disabled:opacity-40 sm:flex-none"
          >
            {blockedByTwin ? "Duplicate photo" : garment ? "Save changes" : "Add piece"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
