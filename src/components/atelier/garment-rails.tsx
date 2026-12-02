import { InfoTip } from "@/components/atelier/info-tip";
import { SmartImage } from "@/components/atelier/smart-image";

/**
 * The Fitting Room's garment pickers: single-select rails for the top and
 * bottom layers, and a multi-select bento for accessories.
 */
export type RailGarment = { id: string; name: string; thumbSrc: string | null; category: string };

type RailProps = {
  title: string;
  hint?: string | undefined;
  empty: string;
  garments: RailGarment[];
  isSelected: (id: string) => boolean;
  onPick: (id: string) => void;
};

function GarmentTile({
  garment,
  selected,
  onPick,
  className = "",
}: {
  garment: RailGarment;
  selected: boolean;
  onPick: (id: string) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(garment.id)}
      aria-pressed={selected}
      className={`border border-border bg-background p-2 text-left transition-colors hover:bg-secondary ${
        selected ? "bg-secondary" : ""
      } ${className}`}
    >
      <div
        className={`aspect-[3/4] overflow-hidden border-2 bg-secondary ${
          selected ? "border-foreground" : "border-transparent"
        }`}
      >
        <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
      </div>
      <p className="copy-sm mt-2 truncate">{garment.name}</p>
    </button>
  );
}

function RailHeader({ title, hint }: { title: string; hint?: string | undefined }) {
  return (
    <div className="flex items-center gap-1.5">
      <h3 className="copy-sm uppercase tracking-[0.18em]">{title}</h3>
      {hint ? <InfoTip>{hint}</InfoTip> : null}
    </div>
  );
}

/** Horizontally scrollable single-select rail for a garment layer. */
export function GarmentRail({ title, hint, empty, garments, isSelected, onPick }: RailProps) {
  return (
    <div>
      <RailHeader title={title} hint={hint} />
      {garments.length === 0 ? (
        <p className="copy-sm mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 w-full max-w-full overflow-hidden">
          <div className="flex w-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2">
          {garments.map((garment) => (
            <GarmentTile
              key={garment.id}
              garment={garment}
              selected={isSelected(garment.id)}
              onPick={onPick}
              className="w-36 shrink-0 snap-start xs:w-40 sm:w-44"
            />
          ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Multi-select bento grid, used for accessories. Phones get a swipeable row instead of a tall grid. */
export function GarmentBento({ title, hint, empty, garments, isSelected, onPick }: RailProps) {
  return (
    <div>
      <RailHeader title={title} hint={hint} />
      {garments.length === 0 ? (
        <p className="copy-sm mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0 lg:grid-cols-6">
          {garments.map((garment, index) => (
            <GarmentTile
              key={garment.id}
              garment={garment}
              selected={isSelected(garment.id)}
              onPick={onPick}
              className={`w-28 shrink-0 snap-start sm:w-auto ${index % 7 === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
