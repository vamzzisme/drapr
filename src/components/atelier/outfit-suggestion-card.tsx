import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SmartImage } from "@/components/atelier/smart-image";
import { matchPieces } from "@/lib/match-garments";
import type { Garment } from "@/lib/wardrobe.server";
import type { StylistOutfit } from "@/lib/stylist.server";

type Props = {
  outfit: StylistOutfit;
  garments: Garment[];
  /** Optional portrait used as the preview backdrop. */
  bodyShot?: string | null;
};

function PieceThumb({ src, label }: { src: string | null; label: string }) {
  return (
    <div className="aspect-[3/4] overflow-hidden bg-secondary">
      <SmartImage src={src} alt={label} fallback={label} />
    </div>
  );
}

export function OutfitSuggestionCard({ outfit, garments, bodyShot = null }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const matched = matchPieces(outfit.pieces, garments);
  const owned = matched.filter((piece) => piece.garment);
  const ids = owned.map((piece) => piece.garment!.id);

  function addToComposer() {
    // Looks is archived, so the stylist's outfit goes straight to Try on.
    void navigate({ to: "/try-on", search: { pieces: ids.join(",") } });
  }

  return (
    <>
      <article className="flex flex-col rounded-[1.75rem] bg-background p-2">
        <div
          className="grid gap-1 overflow-hidden rounded-[1.25rem]"
          style={{ gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, matched.length))}, minmax(0, 1fr))` }}
        >
          {matched.slice(0, 3).map((piece, index) => (
            <PieceThumb
              key={`${piece.label}-${index}`}
              src={piece.garment?.thumbSrc ?? null}
              label={piece.label}
            />
          ))}
        </div>

        <div className="flex flex-1 flex-col px-2 pb-1 pt-3">
          <h3 className="ui-label text-base font-semibold">{outfit.title}</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {matched.map((piece, index) => (
              <li
                key={`${piece.label}-${index}`}
                className={`copy-sm rounded-full px-3 py-1 ${piece.garment ? "bg-card" : "border border-dashed border-border text-muted-foreground"}`}
              >
                {piece.label}
                {piece.garment ? null : <span className="sr-only"> (not in your wardrobe)</span>}
              </li>
            ))}
          </ul>
          <p className="copy-sm mt-3 flex-1 text-muted-foreground">{outfit.why}</p>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="ui-label flex-1 rounded-full bg-card px-4 py-2.5 transition-colors hover:bg-secondary"
            >
              Preview
            </button>
            <button
              type="button"
              onClick={addToComposer}
              disabled={ids.length === 0}
              className="ui-label group inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-background disabled:cursor-not-allowed disabled:opacity-40"
            >
              Try it on
              <ArrowRight className="arrow-nudge h-3.5 w-3.5" />
            </button>
          </div>
          {ids.length === 0 ? (
            <p className="copy-sm mt-2 text-muted-foreground">
              None of these pieces are in your wardrobe yet.
            </p>
          ) : null}
        </div>
      </article>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="lg:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="display text-display-xs">{outfit.title}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-[1.2fr_1fr]">
            <div className="aspect-[3/4] overflow-hidden rounded-[1.25rem] bg-secondary">
              <SmartImage src={bodyShot} alt="" fallback="No portrait yet" />
            </div>
            <div className="grid auto-rows-fr grid-cols-3 gap-2 overflow-hidden rounded-[1.25rem] sm:grid-cols-1">
              {matched.map((piece, index) => (
                <PieceThumb
                  key={`${piece.label}-${index}`}
                  src={piece.garment?.thumbSrc ?? null}
                  label={piece.label}
                />
              ))}
            </div>
          </div>
          <p className="copy-sm text-muted-foreground">{outfit.why}</p>
          <button
            type="button"
            onClick={addToComposer}
            disabled={ids.length === 0}
            className="micro w-full rounded-full bg-foreground py-3.5 text-background disabled:opacity-40"
          >
            Try on {ids.length || "no"} piece{ids.length === 1 ? "" : "s"}
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
