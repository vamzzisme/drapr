import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
      {src ? (
        <img src={src} alt={label} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center p-2 text-center">
          <span className="micro text-muted-foreground line-clamp-3">{label}</span>
        </div>
      )}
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
    void navigate({
      to: "/looks",
      search: { pieces: ids.join(","), name: outfit.title },
    });
  }

  return (
    <>
      <article className="flex flex-col border border-border bg-background">
        <div className="grid grid-cols-3 gap-px bg-border">
          {matched.slice(0, 3).map((piece, index) => (
            <PieceThumb
              key={`${piece.label}-${index}`}
              src={piece.garment?.imageSrc ?? null}
              label={piece.label}
            />
          ))}
        </div>

        <div className="flex flex-1 flex-col p-5">
          <h3 className="display text-display-xs">{outfit.title}</h3>
          <ul className="mt-3 space-y-1">
            {matched.map((piece, index) => (
              <li key={`${piece.label}-${index}`} className="copy-sm flex items-baseline gap-2">
                <span className={piece.garment ? "" : "text-muted-foreground"}>— {piece.label}</span>
                {piece.garment ? null : (
                  <span className="micro text-muted-foreground">not on your rail</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 flex-1 text-sm text-muted-foreground">{outfit.why}</p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="micro border border-foreground px-4 py-2 ink-fill"
            >
              Preview
            </button>
            <button
              type="button"
              onClick={addToComposer}
              disabled={ids.length === 0}
              className="micro group inline-flex items-center gap-2 border border-foreground px-4 py-2 ink-fill disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground"
            >
              Add to composer
              <ArrowRight className="arrow-nudge h-3.5 w-3.5" />
            </button>
          </div>
          {ids.length === 0 ? (
            <p className="micro mt-2 text-muted-foreground">
              None of these pieces are on your rail yet.
            </p>
          ) : null}
        </div>
      </article>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="display text-display-xs">{outfit.title}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-px bg-border sm:grid-cols-[1.2fr_1fr]">
            <div className="aspect-[3/4] overflow-hidden bg-secondary">
              {bodyShot ? (
                <img src={bodyShot} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <span className="micro text-muted-foreground">No portrait yet</span>
                </div>
              )}
            </div>
            <div className="grid auto-rows-fr gap-px bg-border">
              {matched.map((piece, index) => (
                <PieceThumb
                  key={`${piece.label}-${index}`}
                  src={piece.garment?.imageSrc ?? null}
                  label={piece.label}
                />
              ))}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{outfit.why}</p>
          <button
            type="button"
            onClick={addToComposer}
            disabled={ids.length === 0}
            className="micro w-full bg-foreground py-3 text-background ink-fill ink-fill-invert disabled:opacity-40"
          >
            Add {ids.length || "no"} piece{ids.length === 1 ? "" : "s"} to the composer
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
