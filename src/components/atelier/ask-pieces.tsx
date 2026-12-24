import { X } from "lucide-react";

import { LayerPicker } from "@/components/atelier/garment-rails";
import { SmartImage } from "@/components/atelier/smart-image";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MAX_ASK_PIECES } from "@/lib/ask-pieces";
import { CATEGORIES, isPendingId } from "@/lib/queries";
import type { Garment } from "@/lib/wardrobe.server";

/** The stylist chat's clothes picker: tap pieces from the wardrobe to ask about them. */
export function AskPiecesDialog({
  open,
  onOpenChange,
  garments,
  picked,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  garments: Garment[];
  picked: string[];
  onChange: (ids: string[]) => void;
}) {
  // A piece still uploading has no id the server knows yet.
  const saved = garments.filter((garment) => !isPendingId(garment.id));
  const full = picked.length >= MAX_ASK_PIECES;
  const layers = CATEGORIES.map((category) => ({
    key: category,
    title: category.charAt(0).toUpperCase() + category.slice(1),
    empty: "Nothing here yet.",
    garments: saved.filter((garment) => garment.category === category),
    isSelected: (id: string) => picked.includes(id),
    onPick: (id: string) => {
      if (picked.includes(id)) onChange(picked.filter((other) => other !== id));
      else if (!full) onChange([...picked, id]);
    },
  })).filter((layer) => layer.garments.length);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto p-5 lg:max-w-2xl sm:p-6">
        <DialogTitle className="display text-display-xs pr-10">Choose clothes to ask about</DialogTitle>
        <DialogDescription className="copy-sm text-muted-foreground">
          {full ? `That's the most one question can take (${MAX_ASK_PIECES}). Tap one to remove it.` : `Pick up to ${MAX_ASK_PIECES} pieces from your wardrobe.`}
        </DialogDescription>
        <div className="min-w-0">
          {layers.length ? (
            <LayerPicker layers={layers} />
          ) : (
            <p className="copy-sm rounded-2xl bg-card px-4 py-6 text-center text-muted-foreground">
              Your wardrobe is empty. Add a piece first.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="ui-label w-full rounded-full bg-foreground px-4 py-3 text-background"
        >
          {picked.length ? `Ask about ${picked.length} ${picked.length === 1 ? "piece" : "pieces"}` : "Close"}
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** The picked clothes, shown above the message box until the message is sent. */
export function AskPiecesTray({ garments, onRemove }: { garments: Garment[]; onRemove: (id: string) => void }) {
  if (!garments.length) return null;
  return (
    <ul className="mb-2 flex gap-3 overflow-x-auto px-1 pb-1 pt-2" aria-label="Clothes you're asking about">
      {garments.map((garment) => (
        <li key={garment.id} className="relative w-14 shrink-0">
          <span className="relative block aspect-[3/4] overflow-hidden rounded-xl bg-secondary">
            <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
          </span>
          <button
            type="button"
            onClick={() => onRemove(garment.id)}
            aria-label={`Remove ${garment.name}`}
            className="absolute -right-2 -top-2 rounded-full border border-border bg-background p-1"
          >
            <X className="h-3 w-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
