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
      className={`copy-sm inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 capitalize ${
        muted ? "bg-secondary text-muted-foreground line-through decoration-muted-foreground/50" : "bg-background ring-1 ring-border/70"
      }`}
    >
      {shade.hex ? (
        <span
          aria-hidden
          className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10"
          style={{ background: shade.hex }}
        />
      ) : null}
      {shade.name}
    </li>
  );
}
