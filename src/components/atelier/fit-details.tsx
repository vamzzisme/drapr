import { ExternalLink } from "lucide-react";

import { SmartImage } from "@/components/atelier/smart-image";
import { pretty } from "@/lib/queries";
import { formatMoney } from "@/lib/tryon-format";
import type { TryOnJob } from "@/lib/wardrobe.server";

/** The side panel of a fit's lightbox: its rating, the stylist's note and every piece used. */
export function FitDetails({
  job,
  rating,
  onRate,
}: {
  job: TryOnJob;
  rating: boolean;
  onRate: () => void;
}) {
  return (
    <div className="min-w-0 space-y-4">
      {job.noteScore ? (
        <p className="display text-display-sm leading-none">
          {job.noteScore}
          <span className="text-muted-foreground">/10</span>
        </p>
      ) : (
        <button
          type="button"
          onClick={onRate}
          disabled={rating}
          className="micro border border-foreground px-4 py-2 ink-fill disabled:opacity-40"
        >
          {rating ? "Rating…" : "Rate this fit"}
        </button>
      )}
      {job.noteOverall ? (
        <p className="copy-sm border-l-2 border-foreground pl-3">
          {job.noteOverall}
        </p>
      ) : null}
      {job.pieces.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {job.pieces.map((piece) => (
            <li key={piece.id} className="flex gap-3 py-3">
              <span className="h-16 w-12 shrink-0 overflow-hidden bg-secondary">
                <SmartImage src={piece.imageSrc} alt="" fallback="" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="copy-sm truncate">{piece.name}</p>
                <p className="micro mt-0.5 truncate text-muted-foreground">
                  {[piece.brand, piece.colour, pretty(piece.category)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {piece.price ? (
                  <p className="micro mt-1">
                    {formatMoney(piece.price, piece.currency)}
                    {piece.retailer ? ` · ${piece.retailer}` : ""}
                    {piece.size ? ` · size ${piece.size}` : ""}
                  </p>
                ) : (
                  <p className="micro mt-1 text-muted-foreground">In your wardrobe</p>
                )}
                {piece.sourceUrl ? (
                  <a
                    href={piece.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="micro mt-1 inline-flex items-center gap-1 underline underline-offset-4"
                  >
                    View product <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
                {piece.note ? (
                  <p className="copy-sm mt-2 text-muted-foreground">{piece.note}</p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="micro text-muted-foreground">
          The pieces used in this fit are no longer in your wardrobe.
        </p>
      )}
    </div>
  );
}
