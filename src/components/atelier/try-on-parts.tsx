import type { ReactNode } from "react";
import { ChevronDown, Download, Sparkles, Star, Trash2 } from "lucide-react";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { IconAction } from "@/components/atelier/icon-action";
import { ImageField } from "@/components/atelier/image-field";
import { PieceStack } from "@/components/atelier/piece-stack";
import { RestyleCanvas, formatElapsed, useDrapeClock } from "@/components/atelier/restyle-canvas";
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
    <article className="group -ml-px -mt-px border border-border bg-background p-2 sm:p-3">
      <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-secondary">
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
      <p className="copy-sm mt-3 truncate">{job.garmentName ?? "Removed piece"}</p>
      {job.status !== "succeeded" ? (
        <p className="micro mt-1 truncate text-muted-foreground">{pretty(job.status)}</p>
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
      <NotDraped job={job} adding={adding} onAddMissing={onAddMissing} />
      {/* One row on phones: Save shrinks to fit, and Download lives in the
          full-size view there. */}
      <div className="mt-3 flex items-center gap-1 sm:gap-2">
        {/* One save action: saves the fit and, first time, files it as a look too. */}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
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
      <DialogContent className="max-w-lg rounded-none border-border">
        <DialogTitle className="micro">Your body shots</DialogTitle>
        <ImageField value={draft} onChange={onDraft} label="Upload a full-body photo" />
        {draft ? (
          <button
            onClick={() => onUpload(draft)}
            disabled={uploading}
            className="micro w-full bg-foreground py-3 text-background disabled:opacity-40"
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
                  className={`block aspect-[3/4] w-full overflow-hidden border-2 ${
                    activeId === photo.id ? "border-foreground" : "border-transparent"
                  }`}
                >
                  <SmartImage src={photo.thumbSrc} alt="Body shot" fallback="No photo" />
                </button>
                <div className="absolute right-1 top-1 flex gap-1">
                  <IconAction
                    tip={photo.is_primary ? "Default body shot" : "Make default"}
                    onClick={() => onMakeDefault(photo.id)}
                    className="border-foreground bg-background p-1"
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
  );
}

/** The stage: the render being made, the finished one for this pick, or a hint. */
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
}) {
  if (draping) {
    return (
      <div className="aspect-[3/4] w-full border border-border">
        {/* The edit pass works on the render, so show that rather than the bare photo. */}
        <RestyleCanvas
          src={render?.resultSrc ?? photoSrc}
          label={drapingLabel}
          startedAt={drapingSince}
        />
      </div>
    );
  }
  if (render?.resultSrc) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => onOpen(render.id)}
          aria-label="Open result full size"
          className="block aspect-[3/4] w-full overflow-hidden border border-border bg-secondary"
        >
          <SmartImage src={render.resultSrc} alt="Try-on result" fallback="Result unavailable" />
        </button>
        <div className="flex items-center gap-2">
          <IconAction tip="Download" onClick={() => onDownload(render.id)}>
            <Download className="h-3.5 w-3.5" />
          </IconAction>
          {actions}
          <IconAction tip="Delete result" onClick={() => onDelete(render.id)}>
            <Trash2 className="h-3.5 w-3.5" />
          </IconAction>
          <p className="micro ml-auto text-muted-foreground">Already draped</p>
        </div>
        <NotDraped job={render} onAddMissing={onAddMissing && (() => onAddMissing(render.id))} />
      </div>
    );
  }
  return (
    <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 border border-dashed border-border bg-secondary/40 px-6 text-center">
      <Sparkles className="h-5 w-5 text-muted-foreground" />
      <p className="copy-sm text-muted-foreground">{emptyHint}</p>
    </div>
  );
}

/** "Draping 42% · 0:12" for the closed bar. */
function DrapeClock({ since }: { since: number | undefined }) {
  const { percent, seconds } = useDrapeClock(since, true);
  return (
    <span className="tabular-nums">
      Draping {percent}% · {formatElapsed(seconds)}
    </span>
  );
}

/**
 * Phones: one slim bar above the tab bar - only once there is something to run
 * or show - with Drape built in, so the outfit never needs a scroll back up.
 * Tapping the left side opens the stage (`children`) as a sheet.
 */
export function StageBar({
  open,
  onToggle,
  draping,
  drapingSince,
  render,
  picked,
  canRun,
  onRun,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  draping: boolean;
  /** When the drape began (ms), so the closed bar shows its percent and time too. */
  drapingSince?: number | undefined;
  render: TryOnJob | null;
  picked: number;
  canRun: boolean;
  onRun: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 backdrop-blur md:bottom-0 lg:hidden">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-border bg-secondary">
            {render?.resultSrc && !draping ? (
              <SmartImage src={render.resultThumb} alt="" fallback="" />
            ) : (
              <Sparkles className="h-4 w-4 text-muted-foreground" />
            )}
          </span>
          <span className="micro min-w-0 flex-1 truncate">
            {draping
              ? <DrapeClock since={drapingSince} />
              : render
                ? "Your fit"
                : `${picked} ${picked === 1 ? "piece" : "pieces"} picked`}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${open ? "" : "rotate-180"}`}
          />
        </button>
        {!draping && picked ? (
          <button
            type="button"
            onClick={onRun}
            disabled={!canRun}
            className="micro inline-flex shrink-0 items-center gap-1.5 bg-foreground px-4 py-2.5 text-background disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {render ? "Again" : "Drape"}
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="max-h-[70vh] overflow-y-auto border-t border-border px-4 pb-6 pt-4">
          {children}
        </div>
      ) : null}
    </div>
  );
}
