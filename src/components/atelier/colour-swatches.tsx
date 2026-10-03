import { parseShade } from "@/lib/colour-shades";

/** Overlapping circles, one per shade, like a fanned-out swatch card. */
export function SwatchStack({
  shades,
  size = "h-7 w-7",
  label,
}: {
  shades: string[];
  size?: string;
  /** Spoken summary, e.g. "Palette swatches". */
  label: string;
}) {
  const visible = shades.filter(Boolean);
  if (!visible.length) return null;
  return (
    <span role="img" aria-label={label} className="flex items-center">
      {visible.map((hex, index) => (
        <span
          key={`${hex}-${index}`}
          className={`${size} shrink-0 rounded-full border border-border ring-2 ring-background ${
            index ? "-ml-2.5" : ""
          }`}
          style={{ background: hex, zIndex: visible.length - index }}
        />
      ))}
    </span>
  );
}

/** A named chip with its swatch dot. */
export function ShadeChip({ raw, muted = false }: { raw: string; muted?: boolean }) {
  const shade = parseShade(raw);
  return (
    <li
      className={`micro inline-flex items-center gap-2 px-3 py-1.5 capitalize ${
        muted ? "border border-dashed border-border text-muted-foreground" : "border border-foreground"
      }`}
    >
      {shade.hex ? (
        <span
          aria-hidden
          className="h-3 w-3 shrink-0 rounded-full border border-border"
          style={{ background: shade.hex }}
        />
      ) : null}
      {shade.name}
    </li>
  );
}
