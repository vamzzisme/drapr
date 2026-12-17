import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Shuffle, Sparkles, X } from "lucide-react";
import { useState } from "react";

import { SmartImage } from "@/components/atelier/smart-image";
import { STYLES, pickFit, stylesOf, type FitContext, type Style } from "@/lib/studio-feed";
import { isDress } from "@/lib/style-rules";
import type { Garment } from "@/lib/wardrobe.server";

/** Home's "Outfit roulette": a random outfit from your own wardrobe, one tap to drape it. */
export function ShuffleFit({
  garments,
  style = null,
  onClearStyle,
  context = { flatter: [], avoid: [], ratings: [] },
}: {
  garments: Garment[];
  /** The wearer's colouring and past scores, so a spin lands on fits that suit them. */
  context?: FitContext;
  style?: Style | null;
  onClearStyle?: () => void;
}) {
  const day = Math.floor(Date.now() / 86_400_000);
  const [roll, setRoll] = useState(0);
  const fit = pickFit(garments, day * 97 + roll, style, context);
  // A dress is a whole outfit on its own; anything else needs at least two pieces.
  if (!fit.length || (fit.length < 2 && !isDress(fit[0]!))) return null;

  return (
    <section id="roulette" className="mt-5 scroll-mt-20 rounded-[1.75rem] bg-sand/60 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
      <div className="flex items-center justify-between gap-3 px-2 pb-2.5 pt-1.5">
        <div>
          <h2 className="display text-display-xs">Outfit roulette</h2>
          {style ? (
            <button
              type="button"
              onClick={onClearStyle}
              className="copy-sm mt-1 inline-flex items-center gap-1 rounded-full bg-background/70 py-0.5 pl-2.5 pr-1.5"
            >
              <span className="capitalize">{style}</span> only <X className="h-3 w-3" aria-label="Any style" />
            </button>
          ) : (
            <p className="copy-sm mt-0.5 text-muted-foreground">Something unexpected? Let your wardrobe surprise you.</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setRoll((value) => value + 1)}
          aria-label="Spin again"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary transition-transform hover:bg-sand active:rotate-180 active:scale-90"
        >
          <Shuffle className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {fit.map((garment, index) => (
          <div
            key={`${roll}-${garment.id}`}
            className="aspect-[3/4] overflow-hidden rounded-[1.25rem] bg-secondary animate-in fade-in zoom-in-95 duration-500"
            style={{ animationDelay: `${index * 90}ms`, animationFillMode: "both" }}
          >
            <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
          </div>
        ))}
      </div>
      <Link
        to="/try-on"
        search={{ pieces: fit.map((garment) => garment.id).join(",") }}
        className="micro mt-2 flex items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-background transition-transform active:scale-[0.98]"
      >
        <Sparkles className="h-4 w-4" /> Drape this look
      </Link>
    </section>
  );
}

/** Home's quick picks: one tile per style you own a top or dress for. */
export function QuickPicks({ garments, onPick }: { garments: Garment[]; onPick: (style: Style) => void }) {
  const tiles = STYLES.map((style) => ({
    style,
    cover: garments.find(
      (garment) => (garment.category === "tops" || garment.category === "dresses") && stylesOf(garment).includes(style),
    ),
  })).filter((tile) => tile.cover);
  if (tiles.length < 2) return null;

  return (
    <section className="mt-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-display-xs">What are we wearing?</h2>
        <Link to="/wardrobe" className="micro inline-flex items-center gap-1 text-muted-foreground">
          Explore all <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:px-0 lg:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
        {tiles.map(({ style, cover }) => (
          <button
            key={style}
            type="button"
            onClick={() => onPick(style)}
            className="w-[7.5rem] shrink-0 snap-start text-left transition-transform active:scale-[0.97] sm:w-auto"
          >
            <span className="relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-secondary">
              <SmartImage src={cover!.thumbSrc} alt="" fallback={style} />
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
              <span className="ui-label absolute inset-x-0 bottom-0 px-3 pb-2.5 font-semibold capitalize text-white">{style}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
