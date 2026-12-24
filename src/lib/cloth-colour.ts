import { colourRgb } from "./studio-feed";

type Rgb = [number, number, number];
const apart = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

const chroma = (c: Rgb) => Math.max(...c) - Math.min(...c);
/** Hue in degrees. */
function hue([r, g, b]: Rgb): number {
  return ((Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI + 360) % 360;
}

/** The backdrop's colour when the picture's edge is one flat colour (a cut-out on white, a studio shot). */
function backdrop(pixels: Uint8Array, width: number, height: number): Rgb | null {
  const edge: Rgb[] = [];
  const at = (x: number, y: number): Rgb => {
    const i = (y * width + x) * 4;
    return [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
  };
  for (let x = 0; x < width; x += 4) edge.push(at(x, 0), at(x, height - 1));
  for (let y = 0; y < height; y += 4) edge.push(at(0, y), at(width - 1, y));
  const mean = [0, 1, 2].map((c) => edge.reduce((t, p) => t + p[c]!, 0) / edge.length) as Rgb;
  return edge.filter((p) => apart(p, mean) < 24).length > edge.length * 0.8 ? mean : null;
}

/**
 * A piece's main cloth colour, measured from its photo, as "#ad5150" (or two
 * shades of it, "#ad5150 and #d7887e"). The
 * tagged colour word only points at which of the photo's colours is the cloth
 * (not the model's skin or the room); the value itself is always the photo's.
 * Null when it can't tell, and for whites, greys and blacks, where a shaded
 * photo would read darker than the cloth is.
 */
export function clothColour(pixels: Uint8Array, width: number, height: number, tag: string | null | undefined): string | null {
  // "gold and green": one value would paint both parts the same.
  if (/\band\b|[&,/]|multi/i.test(tag ?? "")) return null;
  const word = colourRgb(tag);
  if (!word || chroma(word) < 14) return null;
  const back = backdrop(pixels, width, height);
  const bins = new Map<number, { n: number; sum: Rgb }>();
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const p: Rgb = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    if (pixels[i + 3]! < 250 || (back && apart(p, back) < 24)) continue;
    total += 1;
    const key = ((p[0] >> 5) << 6) | ((p[1] >> 5) << 3) | (p[2] >> 5);
    const bin = bins.get(key) ?? { n: 0, sum: [0, 0, 0] as Rgb };
    bin.n += 1;
    for (let c = 0; c < 3; c += 1) bin.sum[c]! += p[c]!;
    bins.set(key, bin);
  }
  const wanted = hue(word);
  // A colour of another hue is another part of the piece, skin or the room. A wrong value
  // repaints the whole outfit, so no value is better than a doubtful one.
  const groups = [...bins.values()]
    .map((bin) => ({ n: bin.n, mean: bin.sum.map((v) => v / bin.n) as Rgb }))
    .filter((group) => chroma(group.mean) >= 14 && Math.abs(((hue(group.mean) - wanted + 540) % 360) - 180) <= 40);
  const shades = groups
    .map((centre) => {
      const near = groups.filter((group) => apart(group.mean, centre.mean) < 34);
      const n = near.reduce((t, group) => t + group.n, 0);
      const mean = [0, 1, 2].map((c) => near.reduce((t, group) => t + group.mean[c]! * group.n, 0) / n) as Rgb;
      // Cloth is usually the most coloured thing of its hue: more than skin, wood or a wall.
      return { n, mean, score: (n * chroma(mean)) / (1 + (apart(mean, word) / 120) ** 2) };
    })
    .sort((a, b) => b.score - a.score);
  const [first] = shades;
  if (!first || first.n < total * 0.08 || apart(first.mean, word) > 150) return null;
  // A deep pink kurta with a lighter pink dupatta: both shades, so neither takes the other's.
  const second = shades.find((shade) => apart(shade.mean, first.mean) > 60 && shade.score > first.score * 0.45);
  const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return second ? `${hex(first.mean)} and ${hex(second.mean)}` : hex(first.mean);
}
