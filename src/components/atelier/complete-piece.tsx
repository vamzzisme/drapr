import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { guessLength, lengthChoices, PIECE_LENGTHS, type PieceLength } from "@/lib/piece-length";
import { completePiece } from "@/lib/wardrobe.functions";

/**
 * "Complete this piece": the sleeve or leg length, the button, and a
 * side-by-side check before the redrawn piece replaces the photo. Remount it
 * (key) when the photo changes so an old result isn't shown.
 */
export function CompletePiece({
  preview,
  source,
  name,
  category,
  onUse,
  compact = false,
}: {
  /** What the person sees now (a data URL or the stored photo's URL). */
  preview: string;
  /** What the server completes: a fresh upload, or a saved piece read on the server. */
  source: { imageDataUrl: string } | { garmentId: string };
  name: string;
  category: string;
  /** The completed photo, and the sleeve or leg length it was completed with, for the piece to keep. */
  onUse: (imageDataUrl: string, length: PieceLength | null) => void;
  compact?: boolean;
}) {
  const queryClient = useQueryClient();
  const [completed, setCompleted] = useState<{ image: string; length: PieceLength | null } | null>(null);
  // Guessed from the name so it doesn't draw full sleeves on a half-sleeve shirt.
  const [length, setLength] = useState<PieceLength | null>(null);
  const lengths = lengthChoices(category);
  const picked = length && lengths.includes(length) ? length : guessLength(name, category);
  const complete = useMutation({
    mutationFn: () => completePiece({ data: { ...source, name, category, ...(picked ? { length: picked } : {}) } }),
    onSuccess: (result) => setCompleted({ image: result.imageDataUrl, length: picked }),
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["allowance"] }),
  });

  if (completed) {
    return (
      <div className="space-y-3 rounded-2xl bg-secondary/60 p-3">
        <div className="grid grid-cols-2 gap-2">
          {[
            ["Your photo", preview],
            ["Completed", completed.image],
          ].map(([label, src]) => (
            <figure key={label} className="space-y-1">
              <img src={src} alt={label} className="aspect-[3/4] w-full rounded-xl bg-white object-contain" />
              <figcaption className="micro text-center text-muted-foreground">{label}</figcaption>
            </figure>
          ))}
        </div>
        <p className="copy-sm text-muted-foreground">Anything your photo didn't show is the AI's guess. Check it matches.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setCompleted(null)} className="ui-label flex-1 rounded-full bg-card px-4 py-2.5">
            Keep mine
          </button>
          <button
            type="button"
            onClick={() => onUse(completed.image, completed.length)}
            className="ui-label flex-1 rounded-full bg-foreground px-4 py-2.5 text-background"
          >
            Use completed
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {lengths.length ? (
        <div className={`flex flex-wrap gap-1.5 ${compact ? "" : "justify-center"}`} role="radiogroup" aria-label="Length">
          {lengths.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={picked === key}
              onClick={() => setLength(key)}
              className={`ui-label rounded-full px-3 py-1.5 transition-colors ${picked === key ? "bg-foreground text-background" : "bg-secondary hover:bg-sand"}`}
            >
              {PIECE_LENGTHS[key][0]}
            </button>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => complete.mutate()}
        disabled={complete.isPending}
        className={`ui-label flex items-center justify-center rounded-full bg-secondary transition-colors hover:bg-sand disabled:opacity-40 ${compact ? "px-3 py-1.5" : "w-full px-4 py-3"}`}
      >
        {complete.isPending ? "Completing…" : "Complete this piece"}
      </button>
    </div>
  );
}
