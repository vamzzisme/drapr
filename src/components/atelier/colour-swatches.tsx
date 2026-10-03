/**
 * Colour swatches for the stylist's notes. The model writes colours as
 * "shade name #RRGGBB"; older reports have just a name, which still gets a
 * swatch when the browser knows it as a CSS colour ("navy", "olive"...).
 */
export type Shade = { name: string; hex: string | null };

const HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i;

export function parseShade(raw: string): Shade {
  const match = raw.match(HEX);
  const name = raw.replace(HEX, "").replace(/[\s,(-]+$/, "").trim() || raw.trim();
  if (match) return { name, hex: match[0] };
  const css = name.toLowerCase().replace(/\s+/g, "");
  const known = typeof CSS !== "undefined" && CSS.supports?.("color", css);
  return { name, hex: known ? css : null };
}

/** Representative shades for each undertone, so the word has a picture next to it. */
const UNDERTONE_SHADES: Record<string, string[]> = {
  warm: ["#c8743c", "#e3b04b", "#8a5a2b"],
  cool: ["#4b6a9b", "#9aa9c9", "#6e4a7e"],
  neutral: ["#b7a99a", "#7e8c8d", "#d9cfc1"],
  olive: ["#7c7a3e", "#a68a5b", "#5e6b4e"],
};

export function undertoneShades(undertone: string | null | undefined): string[] {
  const key = Object.keys(UNDERTONE_SHADES).find((name) => undertone?.toLowerCase().includes(name));
  return key ? UNDERTONE_SHADES[key]! : [];
}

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

/** The hex values of a list of colours, for a stack. */
export function hexesOf(list: string[]): string[] {
  return list.map((raw) => parseShade(raw).hex).filter((hex): hex is string => Boolean(hex));
}
