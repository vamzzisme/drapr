import { useState, type ReactNode } from "react";
import { Bookmark, Camera, Check, Download, Sparkles, Star, Trash2 } from "lucide-react";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { IconAction } from "@/components/atelier/icon-action";
import { ImageField } from "@/components/atelier/image-field";
import { PhotoTips } from "@/components/atelier/photo-tips";
import { cardMedia, softCard } from "@/components/atelier/page-top";
import { PieceStack } from "@/components/atelier/piece-stack";
import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
import { SmartImage } from "@/components/atelier/smart-image";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { isCloseUp, isExtraShot, POSES, type ShotLabel } from "@/lib/body-shots";
import { pretty } from "@/lib/queries";
import { formatMoney } from "@/lib/tryon-format";
import type { BodyPhoto, TryOnJob } from "@/lib/wardrobe.server";

/* Pieces of the Try on page that hold no state of their own, kept here so the page stays readable. */

/** Outer layers and accessories the browser edit pass can still add. */
const ADDABLE = new Set([
  "outerwear",
  "footwear",
  "caps",
  "eyewear",
  "bags",
  "jewellery",
  "watches",
  "accessories",
]);

/** Names the pieces a try-on left out, so a partial outfit never passes as complete. */
function NotDraped({
  job,
  adding,
  onAddMissing,
}: {
  job: TryOnJob;
  adding?: boolean;
  onAddMissing?: (() => void) | undefined;
}) {
  const skipped = new Set(job.skipped_garment_ids ?? []);
  const missing = job.pieces.filter((piece) => skipped.has(piece.id));
  if (job.status !== "succeeded" || missing.length === 0) return null;
  const canAdd = missing.some((piece) => ADDABLE.has(piece.category));
  return (
    <p className="micro mt-1 text-muted-foreground">
      {adding ? "Adding " : "Not draped: "}
      {missing.map((piece) => piece.name).join(", ")}
      {canAdd && onAddMissing && !adding ? (
        <>
          {" · "}
          <button
            type="button"
            onClick={onAddMissing}
            className="underline underline-offset-4 hover:text-foreground"
          >
            Add them
          </button>
        </>
      ) : null}
    </p>
  );
}

/** One draped fit in the Results grid. */
export function ResultCard({
  job,
  onOpen,
  onSave,
  saving,
  onDownload,
  actions,
  onDelete,
  adding = false,
  onAddMissing,
}: {
  job: TryOnJob;
  adding?: boolean;
  /** Runs the in-browser edit pass for the skipped outer layer / accessories. */
  onAddMissing?: (() => void) | undefined;
  onOpen: () => void;
  onSave: () => void;
  saving: boolean;
  onDownload: () => void;
  /** Ask-the-stylist and share-link buttons, which need page state. */
  actions: ReactNode;
  onDelete: () => void;
}) {
  return (
    <article className={`group flex flex-col ${softCard}`}>
      <div
        className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-secondary ${cardMedia}`}
      >
        {job.status === "succeeded" && job.resultSrc ? (
          <>
            <button
              type="button"
              onClick={onOpen}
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
            <PieceStack pieces={job.pieces} />
          </>
        ) : job.status === "failed" ? (
          <span className="micro px-3 text-center text-destructive">Failed</span>
        ) : (
          <RestyleCanvas
            label={pretty(job.status)}
            startedAt={Date.parse(job.started_at ?? job.created_at) || undefined}
            showProgress={job.status === "running"}
          />
        )}
        {/* One save action: saves the fit and, first time, files it as a look too. */}
        {job.status === "succeeded" ? (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            aria-pressed={job.is_saved}
            aria-label={job.is_saved ? "Saved" : "Save"}
            className={`absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-full backdrop-blur transition-transform active:scale-90 disabled:opacity-40 ${
              job.is_saved ? "bg-foreground text-background" : "bg-background/75 text-foreground"
            }`}
          >
            <Bookmark className={`h-4 w-4 ${job.is_saved ? "fill-current" : ""}`} />
          </button>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col">
        <div className="px-2 pt-3">
          <p className="copy-sm truncate font-medium">{job.garmentName ?? "Removed piece"}</p>
          {job.status !== "succeeded" ? (
            <p className="copy-sm mt-0.5 truncate capitalize text-muted-foreground">
              {pretty(job.status)}
            </p>
          ) : null}
          {job.pieces.length ? (
            <p className="copy-sm mt-0.5 truncate text-muted-foreground">
              {job.pieces.length} {job.pieces.length === 1 ? "piece" : "pieces"}
              {(() => {
                const priced = job.pieces.filter((piece) => piece.price);
                if (!priced.length) return "";
                const total = priced.reduce((sum, piece) => sum + (piece.price ?? 0), 0);
                return ` · from ${formatMoney(total, priced[0]!.currency)}`;
              })()}
              {job.status === "succeeded" && job.noteScore ? ` · ★ ${job.noteScore}/10` : ""}
            </p>
          ) : null}
          <NotDraped job={job} adding={adding} onAddMissing={onAddMissing} />
        </div>
        {/* Round actions sit in the card's bottom corners, on the same curve as the card. */}
        <div className="mt-auto flex items-center justify-between gap-1 pt-3">
          {job.status === "succeeded" && job.resultSrc ? (
            <IconAction tip="Download" onClick={onDownload}>
              <Download className="h-4 w-4" />
            </IconAction>
          ) : null}
          {job.status === "succeeded" && job.resultSrc ? actions : null}
          <ConfirmDelete
            title="Delete this try-on?"
            description="It goes from your try-ons and any share link stops working."
            onConfirm={onDelete}
          >
            {(ask) => (
              <IconAction tip="Delete result" onClick={ask}>
                <Trash2 className="h-4 w-4" />
              </IconAction>
            )}
          </ConfirmDelete>
        </div>
      </div>
    </article>
  );
}

/** Upload, pick, set the default and delete body shots. */
export function BodyShotsDialog({
  open,
  onOpenChange,
  photos,
  activeId,
  draft,
  onDraft,
  onUpload,
  uploading,
  onSelect,
  onMakeDefault,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: BodyPhoto[];
  activeId: string | null;
  draft: string | null;
  onDraft: (value: string | null) => void;
  onUpload: (imageDataUrl: string, label: ShotLabel | null) => void;
  uploading: boolean;
  onSelect: (id: string) => void;
  onMakeDefault: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  /** What the new photo shows: "" is a plain full-body shot. */
  const [shows, setShows] = useState<ShotLabel | "">("");
  const preview = photos.find((photo) => photo.id === previewId) ?? null;

  /** Star, use and delete, in one row along the bottom of a photo. */
  const actionsFor = (photo: BodyPhoto, size: "sm" | "lg") => {
    const button =
      size === "sm"
        ? "flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-black backdrop-blur transition-transform active:scale-90"
        : "flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-black backdrop-blur transition-transform active:scale-90";
    const icon = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
    const inUse = activeId === photo.id;
    return (
      <div className="flex items-center justify-between gap-1">
        {/* A close-up is never the default shot; the empty spot keeps the row's layout. */}
        {isCloseUp(photo.label) ? (
          <span className={`${button} invisible`} aria-hidden />
        ) : (
        <button
          type="button"
          onClick={() => onMakeDefault(photo.id)}
          aria-pressed={photo.is_primary}
          aria-label={photo.is_primary ? "Default body shot" : "Make default"}
          className={button}
        >
          <Star className={`${icon} ${photo.is_primary ? "fill-amber-400 stroke-amber-400" : ""}`} />
        </button>
        )}
        <button
          type="button"
          onClick={() => onSelect(photo.id)}
          aria-pressed={inUse}
          aria-label={inUse ? "In use" : "Use this photo"}
          className={`${button} ${inUse ? "!bg-foreground !text-background" : ""}`}
        >
          <Check className={icon} strokeWidth={3} />
        </button>
        <ConfirmDelete
          title="Delete this photo?"
          description="Try-ons made from this photo go too. You can't undo this."
          onConfirm={() => {
            setPreviewId(null);
            onDelete(photo.id);
          }}
        >
          {(ask) => (
            <button type="button" onClick={ask} aria-label="Delete photo" className={button}>
              <Trash2 className={icon} />
            </button>
          )}
        </ConfirmDelete>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="lg:max-w-lg">
        <DialogTitle className="display text-display-xs">Your body shots</DialogTitle>
        {photos.length ? (
          <>
            <p className="copy-sm -mt-2 text-muted-foreground">
              Tap a photo to see it big. ★ sets your default, ✓ uses it now.
            </p>
            <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 pt-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className={`relative w-32 shrink-0 snap-start overflow-hidden rounded-[1.25rem] bg-secondary transition-shadow ${
                    activeId === photo.id ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewId(photo.id)}
                    aria-label="Preview body shot"
                    className="block aspect-[3/4] w-full"
                  >
                    <SmartImage src={photo.thumbSrc} alt="Body shot" fallback="No photo" />
                  </button>
                  {isExtraShot(photo.label) ? (
                    <span className="pointer-events-none absolute left-1.5 top-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white backdrop-blur">
                      {photo.label}
                    </span>
                  ) : null}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-1.5 pb-1.5 pt-8 [&_button]:pointer-events-auto">
                    {actionsFor(photo, "sm")}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}
        <div className={photos.length && !draft ? "mx-auto w-full max-w-[11rem]" : ""}>
          <ImageField
            value={draft}
            onChange={onDraft}
            cropAspect={3 / 4}
            label={photos.length ? "Add another" : "Upload a full-body photo"}
          />
        </div>
        {draft ? null : <PhotoTips kind="body" />}
        {photos.length && !draft ? (
          <p className="copy-sm text-center text-muted-foreground">
            Add a pose to drape outfits in it, or a face close-up to see earrings and glasses in detail. Watches and
            shoes get their own close-ups from your full-body shot.
          </p>
        ) : null}
        {draft ? (
          <label className="copy-sm flex flex-col gap-1.5">
            <span className="micro text-muted-foreground">This photo shows</span>
            <select
              value={shows}
              onChange={(event) => setShows(event.target.value as ShotLabel | "")}
              className="rounded-full border border-border bg-background px-4 py-3"
            >
              <option value="">My full body, standing</option>
              <optgroup label="A pose (full body)">
                {POSES.map((pose) => (
                  <option key={pose} value={pose}>
                    {pose}
                  </option>
                ))}
              </optgroup>
              <option value="Close-up: face">A close-up of my face and neck, for earrings, necklaces and glasses</option>
            </select>
          </label>
        ) : null}
        {draft ? (
          <button
            onClick={() => onUpload(draft, shows || null)}
            disabled={uploading}
            className="micro w-full rounded-full bg-foreground py-3.5 text-background disabled:opacity-40"
          >
            {uploading ? "Saving…" : "Save body shot"}
          </button>
        ) : null}
      </DialogContent>

      {/* Full-size preview of one body shot, with the same actions along its bottom. */}
      <Dialog open={Boolean(preview)} onOpenChange={(next) => !next && setPreviewId(null)}>
        <DialogContent className="lg:max-w-md p-3 sm:p-3">
          <DialogTitle className="sr-only">Body shot</DialogTitle>
          {preview ? (
            <div className="relative overflow-hidden rounded-[1.25rem] bg-secondary">
              <div className="aspect-[3/4] max-h-[70vh] w-full">
                <SmartImage src={preview.imageSrc ?? preview.thumbSrc} alt="Body shot" fallback="No photo" />
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-4 pb-4 pt-16">
                {actionsFor(preview, "lg")}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

/**
 * The stage: one big rounded photo. While draping it plays the drape
 * animation; a finished render wipes in with its actions floating down the
 * right edge; otherwise it shows the body shot with a hint, or asks for one.
 */
/**
 * Tablet and desktop show the whole photo over a soft blurred copy of it; on
 * phones the photo fills the box instead (anchored at the top).
 */
function FitBackdrop({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className="pointer-events-none absolute inset-0 hidden h-full w-full scale-110 object-cover opacity-60 blur-2xl md:block"
    />
  );
}

export function Stage({
  draping,
  photoSrc,
  render,
  onOpen,
  onDownload,
  actions,
  onDelete,
  emptyHint,
  drapingLabel = "Draping the garment",
  drapingSince,
  drapingFine = false,
  onAddMissing,
  onAddPhoto,
  overlay,
  caption,
  className = "aspect-[3/4]",
}: {
  draping: boolean;
  /** When this drape started (ms), so the percentage survives closing the sheet. */
  drapingSince?: number | undefined;
  /** The finer model is drawing it: the loading line says so in green. */
  drapingFine?: boolean | undefined;
  /** What the canvas says while working, e.g. while the edit pass adds accessories. */
  drapingLabel?: string | undefined;
  onAddMissing?: ((id: string) => void) | undefined;
  photoSrc: string | null;
  /** This pick's finished render, if there is one. */
  render: TryOnJob | null;
  onOpen: (id: string) => void;
  onDownload: (id: string) => void;
  actions: ReactNode;
  onDelete: (id: string) => void;
  emptyHint: string;
  /** Opens the body-shot uploader; shown when there is no photo yet. */
  onAddPhoto?: (() => void) | undefined;
  /** Floats at the top-right of the photo (the body-shot switcher). */
  overlay?: ReactNode;
  /** Small white text along the bottom of a finished render (the stylist's rating). */
  caption?: ReactNode;
  /** Sizing of the photo box. */
  className?: string;
}) {
  const frame = `relative w-full overflow-hidden rounded-[1.75rem] bg-secondary shadow-[0_24px_60px_-30px_rgb(0_0_0/0.45)] ${className}`;
  let body: ReactNode;
  if (draping) {
    // The edit pass works on the render, so show that rather than the bare photo.
    body = (
      <RestyleCanvas
        src={render?.resultSrc ?? photoSrc}
        label={drapingLabel}
        startedAt={drapingSince}
        fine={drapingFine}
      />
    );
  } else if (render?.resultSrc) {
    body = (
      <>
        <button
          key={render.id}
          type="button"
          onClick={() => onOpen(render.id)}
          aria-label="Open result full size"
          className="drape-reveal block h-full w-full"
        >
          <FitBackdrop src={render.resultSrc} />
          <SmartImage
            src={render.resultSrc}
            alt="Try-on result"
            fallback="Result unavailable"
            loading="eager"
            className="md:bg-transparent"
            imgClassName="object-top md:object-contain"
          />
        </button>
        {/* Zoom-ins of the extras (face, wrist, feet), cut from this render, along the top. */}
        {render.detailSrc ? (
          <button
            type="button"
            onClick={() => onOpen(render.id)}
            aria-label="Open zoom-ins of your extras"
            className="absolute left-3 top-3 z-10 h-[22%] max-w-[calc(100%-5.5rem)] overflow-hidden rounded-xl shadow-[0_8px_20px_-8px_rgb(0_0_0/0.5)] ring-2 ring-white"
          >
            <img src={render.detailSrc} alt="Zoom-ins of your extras" className="block h-full w-auto max-w-none" />
          </button>
        ) : null}
        <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-2 [&_button]:h-10 [&_button]:w-10 [&_button]:rounded-full [&_button]:border-0 [&_button]:bg-background/80 [&_button]:shadow-[0_6px_18px_-8px_rgb(0_0_0/0.4)] [&_button]:backdrop-blur-md">
          <IconAction tip="Download" onClick={() => onDownload(render.id)}>
            <Download className="h-4 w-4" />
          </IconAction>
          {actions}
          <ConfirmDelete
            title="Delete this try-on?"
            description="It goes from your try-ons and any share link stops working."
            onConfirm={() => onDelete(render.id)}
          >
            {(ask) => (
              <IconAction tip="Delete result" onClick={ask}>
                <Trash2 className="h-4 w-4" />
              </IconAction>
            )}
          </ConfirmDelete>
        </div>
      </>
    );
  } else if (photoSrc) {
    body = (
      <>
        <FitBackdrop src={photoSrc} />
        <SmartImage
          src={photoSrc}
          alt="Your body shot"
          fallback=""
          loading="eager"
          className="md:bg-transparent"
          imgClassName="object-top md:object-contain"
        />
        <p
          className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-4 pb-4 pt-16 text-[12px] font-medium text-white"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          {emptyHint}
        </p>
      </>
    );
  } else {
    body = (
      <button
        type="button"
        onClick={onAddPhoto}
        className="flex h-full w-full flex-col items-center justify-center gap-4 px-8 text-center"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-foreground text-background shadow-[0_14px_30px_-12px_rgb(0_0_0/0.5)]">
          <Camera className="h-6 w-6" />
        </span>
        <span className="display text-display-xs">Add a photo of you</span>
        <span className="copy-sm max-w-[16rem] text-muted-foreground">
          Full length, facing the camera, in good light. Fitted clothes work best.
        </span>
        <span className="micro rounded-full bg-card px-5 py-3 ring-1 ring-border">
          Upload a photo
        </span>
      </button>
    );
  }
  return (
    <div>
      <div className={frame} data-tour="stage">
        {body}
        {render?.resultSrc && caption && !draping ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent pb-4 pl-4 pr-[4.5rem] pt-20 text-[12px] font-medium leading-snug text-white [&_button]:pointer-events-auto">
            {caption}
          </div>
        ) : null}
        {overlay && !draping ? <div className="absolute right-3 top-3 z-10">{overlay}</div> : null}
      </div>
      {render && !draping ? (
        <NotDraped job={render} onAddMissing={onAddMissing && (() => onAddMissing(render.id))} />
      ) : null}
    </div>
  );
}

const REPORT_REASONS = [
  "Wrong piece or colour",
  "A piece is missing",
  "Face or body changed",
  "Looks distorted",
  "Something else",
] as const;

/**
 * "This drape is wrong": a reason, an optional note, sent to the owner's
 * feedback inbox with the drape's id so it can be looked up.
 */
export function ReportDrape({
  onSend,
  children,
}: {
  onSend: (report: { reason: string; note: string }) => Promise<unknown>;
  children: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    if (!reason) return;
    setSending(true);
    try {
      await onSend({ reason, note: note.trim() });
      setOpen(false);
      setReason(null);
      setNote("");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {children(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="lg:max-w-sm">
          <DialogTitle>What's wrong with this drape?</DialogTitle>
          <div className="flex flex-wrap gap-2">
            {REPORT_REASONS.map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={reason === label}
                onClick={() => setReason(label)}
                className={`ui-label rounded-full px-3.5 py-2 transition-colors ${
                  reason === label ? "bg-foreground text-background" : "bg-secondary hover:bg-sand"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 500))}
            placeholder="Anything else? (optional)"
            rows={3}
            className="copy-sm w-full rounded-2xl bg-secondary px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="button"
            disabled={!reason || sending}
            onClick={() => void send()}
            className="ui-label w-full rounded-full bg-foreground px-4 py-3 text-background transition-opacity disabled:opacity-30"
          >
            {sending ? "Sending…" : "Send report"}
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
