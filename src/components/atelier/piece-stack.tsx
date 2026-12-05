import type { TryOnPieceDetail } from "@/lib/wardrobe.server";

/** How many pieces show before the rest fold into "+n". */
const SHOWN = 4;

/**
 * The pieces a try-on used, as small overlapping tiles in the bottom-right
 * corner of its picture. Drawn on top of the image, never burned into it.
 * The parent must be `relative`.
 */
export function PieceStack({ pieces }: { pieces: Pick<TryOnPieceDetail, "id" | "name" | "imageSrc">[] }) {
  const withImage = pieces.filter((piece) => piece.imageSrc);
  if (!withImage.length) return null;
  const shown = withImage.slice(0, SHOWN);
  const more = withImage.length - shown.length;
  return (
    <div
      className="pointer-events-none absolute bottom-1.5 right-1.5 flex flex-row-reverse sm:bottom-2 sm:right-2"
      aria-label={`Pieces: ${withImage.map((piece) => piece.name).join(", ")}`}
    >
      {more > 0 ? (
        <span className="micro -ml-2 flex size-7 items-center justify-center rounded-lg border-2 border-background bg-foreground text-background shadow-sm first:ml-0 sm:-ml-2.5 sm:size-9">
          +{more}
        </span>
      ) : null}
      {[...shown].reverse().map((piece) => (
        <img
          key={piece.id}
          src={piece.imageSrc!}
          alt=""
          loading="lazy"
          className="-ml-2 size-7 rounded-lg border-2 border-background bg-[#e8f0fa] object-contain shadow-sm first:ml-0 sm:-ml-2.5 sm:size-9"
        />
      ))}
    </div>
  );
}
