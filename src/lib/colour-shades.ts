/**
 * Colour swatches for the stylist's notes. The model writes colours as
 * "shade name #RRGGBB"; older reports have just a name, which still gets a
 * swatch when the browser knows it as a CSS colour ("navy", "olive"...).
 */
export type Shade = { name: string; hex: string | null };

const HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i;

export function parseShade(raw: string): Shade {
  const match = raw.match(HEX);
  const name =
    raw
      .replace(HEX, "")
      .replace(/\(\s*\)/g, "")
      .replace(/[\s,:(-]+$/, "")
      .trim() || raw.trim();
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

/** The hex values of a list of colours, for a stack. */
export function hexesOf(list: string[]): string[] {
  return list.map((raw) => parseShade(raw).hex).filter((hex): hex is string => Boolean(hex));
}

/**
 * A retailer search for a piece in a shade.
 * ponytail: plain Google Shopping search; route through an affiliate network once one is signed.
 */
export function shopUrl(query: string): string {
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`;
}

/** What to buy next to a piece of each category, for palette-matched shop links. */
const PAIRS_WITH: Record<string, string> = {
  tops: "trousers",
  bottoms: "shirt",
  dresses: "jacket",
  outerwear: "knit sweater",
  footwear: "chinos",
};

/** Up to four shop searches: the piece that pairs with this one, in shades from the client's palette. */
export function palettePairings(
  category: string,
  colour: string | null,
  palette: string[],
): Array<{ label: string; hex: string | null; href: string }> {
  const item = PAIRS_WITH[category];
  if (!item) return [];
  const own = colour?.trim().toLowerCase();
  return palette
    .map(parseShade)
    .filter((shade) => shade.name.toLowerCase() !== own)
    .slice(0, 4)
    .map((shade) => ({
      label: `${shade.name} ${item}`,
      hex: shade.hex,
      href: shopUrl(`${shade.name} ${item}`),
    }));
}
