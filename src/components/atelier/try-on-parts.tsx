import type { ReactNode } from "react";
import { Camera, Download, Sparkles, Star, Trash2 } from "lucide-react";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { IconAction } from "@/components/atelier/icon-action";
import { ImageField } from "@/components/atelier/image-field";
import { PieceStack } from "@/components/atelier/piece-stack";
import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
import { SmartImage } from "@/components/atelier/smart-image";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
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
    <article className="group flex flex-col rounded-3xl bg-card p-1.5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
      <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-[1.15rem] bg-secondary">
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
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1">
      <p className="copy-sm mt-2.5 truncate font-medium">{job.garmentName ?? "Removed piece"}</p>
      {job.status !== "succeeded" ? (
        <p className="copy-sm mt-0.5 truncate capitalize text-muted-foreground">{pretty(job.status)}</p>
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
      {/* One row on phones: Save shrinks to fit, and Download lives in the
          full-size view there. */}
      <div className="mt-auto flex items-center gap-1 pt-2.5 sm:gap-1.5 [&>button:not(:first-child)]:rounded-full [&>button:not(:first-child)]:border-0 [&>button:not(:first-child)]:bg-secondary [&>button:not(:first-child)]:p-2 [&>span>button]:rounded-full [&>span>button]:border-0 [&>span>button]:bg-secondary [&>span>button]:p-2">
        {/* One save action: saves the fit and, first time, files it as a look too. */}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className={`micro min-w-0 flex-1 truncate rounded-full px-1 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            job.is_saved ? "bg-foreground text-background" : "bg-sand text-sand-foreground"
          }`}
        >
          {job.is_saved ? "Saved" : "Save"}
        </button>
        {job.status === "succeeded" && job.resultSrc ? (
          <span className="hidden sm:inline-flex">
            <IconAction tip="Download" onClick={onDownload}>
              <Download className="h-3.5 w-3.5" />
            </IconAction>
          </span>
        ) : null}
        {job.status === "succeeded" && job.resultSrc ? actions : null}
        <IconAction tip="Delete result" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" />
        </IconAction>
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
  onUpload: (imageDataUrl: string) => void;
  uploading: boolean;
  onSelect: (id: string) => void;
  onMakeDefault: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-border">
        <DialogTitle className="micro">Your body shots</DialogTitle>
        <ImageField value={draft} onChange={onDraft} label="Upload a full-body photo" />
        {draft ? (
          <button
            onClick={() => onUpload(draft)}
            disabled={uploading}
            className="micro w-full rounded-full bg-foreground py-3.5 text-background disabled:opacity-40"
          >
            {uploading ? "Saving…" : "Save body shot"}
          </button>
        ) : null}
        {photos.length ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((photo) => (
              <div key={photo.id} className="group relative">
                <button
                  onClick={() => onSelect(photo.id)}
                  className={`block aspect-[3/4] w-full overflow-hidden rounded-2xl transition-all ${
                    activeId === photo.id ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""
                  }`}
                >
                  <SmartImage src={photo.thumbSrc} alt="Body shot" fallback="No photo" />
                </button>
                <div className="absolute right-1 top-1 flex gap-1">
                  <IconAction
                    tip={photo.is_primary ? "Default body shot" : "Make default"}
                    onClick={() => onMakeDefault(photo.id)}
                    className="rounded-full border-0 bg-background/85 p-1.5 backdrop-blur"
                  >
                    <Star
                      className={`h-3 w-3 ${photo.is_primary ? "fill-accent text-accent" : ""}`}
                    />
                  </IconAction>
                  <ConfirmDelete
                    title="Delete this photo?"
                    description="Try-ons made from this photo go too. You can't undo this."
                    onConfirm={() => onDelete(photo.id)}
                  >
                    {(ask) => (
                      <IconAction
                        tip="Delete photo"
                        onClick={ask}
                        className="rounded-full border-0 bg-background/85 p-1.5 backdrop-blur"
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
  );
}

/**
 * The stage: one big rounded photo. While draping it plays the drape
 * animation; a finished render wipes in with its actions floating down the
 * right edge; otherwise it shows the body shot with a hint, or asks for one.
 */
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
  onAddMissing,
  onAddPhoto,
  overlay,
  className = "aspect-[3/4]",
}: {
  draping: boolean;
  /** When this drape started (ms), so the percentage survives closing the sheet. */
  drapingSince?: number | undefined;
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
  /** Floats over the top-left of the photo (the body-shot switcher). */
  overlay?: ReactNode;
  /** Sizing of the photo box. */
  className?: string;
}) {
  const frame = `relative w-full overflow-hidden rounded-[1.75rem] bg-secondary shadow-[0_24px_60px_-30px_rgb(0_0_0/0.45)] ${className}`;
  let body: ReactNode;
  if (draping) {
    // The edit pass works on the render, so show that rather than the bare photo.
    body = <RestyleCanvas src={render?.resultSrc ?? photoSrc} label={drapingLabel} startedAt={drapingSince} />;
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
          <SmartImage src={render.resultSrc} alt="Try-on result" fallback="Result unavailable" />
        </button>
        <div className="absolute bottom-3 right-3 flex flex-col gap-2 [&_button]:h-10 [&_button]:w-10 [&_button]:rounded-full [&_button]:border-0 [&_button]:bg-background/80 [&_button]:shadow-[0_6px_18px_-8px_rgb(0_0_0/0.4)] [&_button]:backdrop-blur-md">
          <IconAction tip="Download" onClick={() => onDownload(render.id)}>
            <Download className="h-4 w-4" />
          </IconAction>
          {actions}
          <IconAction tip="Delete result" onClick={() => onDelete(render.id)}>
            <Trash2 className="h-4 w-4" />
          </IconAction>
        </div>
      </>
    );
  } else if (photoSrc) {
    body = (
      <>
        <SmartImage src={photoSrc} alt="Your body shot" fallback="" loading="eager" />
        <p className="ui-label absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl bg-background/75 px-4 py-3 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.35)] backdrop-blur-xl">
          <Sparkles className="h-4 w-4 shrink-0 text-foreground" />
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
        <span className="micro rounded-full bg-card px-5 py-3 ring-1 ring-border">Upload a photo</span>
      </button>
    );
  }
  return (
    <div>
      <div className={frame}>
        {body}
        {overlay && !draping ? <div className="absolute left-3 top-3">{overlay}</div> : null}
      </div>
      {render && !draping ? (
        <NotDraped job={render} onAddMissing={onAddMissing && (() => onAddMissing(render.id))} />
      ) : null}
    </div>
  );
}
