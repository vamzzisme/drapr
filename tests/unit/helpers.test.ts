/** Pure helpers behind the colour chips, shop links and stylist piece matching. */
import { describe, expect, test } from "bun:test";

import { palettePairings, parseShade, shopUrl } from "../../src/lib/colour-shades";
import { matchPieces } from "../../src/lib/match-garments";
import type { Garment } from "../../src/lib/wardrobe.server";
import { extractLink } from "../../src/lib/utils";
import { estimatedPercent } from "../../src/components/atelier/restyle-canvas";

describe("colour shades", () => {
  test("reads 'name #hex' and keeps the name", () => {
    expect(parseShade("ink navy #1F2A44")).toEqual({ name: "ink navy", hex: "#1F2A44" });
  });

  test("pairs the matching piece in palette shades, skipping the garment's own colour", () => {
    const out = palettePairings("tops", "ink navy", ["ink navy #1F2A44", "warm ivory #F3EBDD"]);
    expect(out).toEqual([
      { label: "warm ivory trousers", hex: "#F3EBDD", href: shopUrl("warm ivory trousers") },
    ]);
    expect(palettePairings("bags", null, ["rust #B7410E"])).toEqual([]);
  });
});

describe("matchPieces", () => {
  const garment = (id: string, name: string, extra: Partial<Garment> = {}) =>
    ({ id, name, category: "tops", colour: null, brand: null, ...extra }) as Garment;

  test("matches stylist names to wardrobe pieces without reusing one", () => {
    const wardrobe = [
      garment("1", "White oxford shirt"),
      garment("2", "Navy chinos", { category: "bottoms" }),
    ];
    const out = matchPieces(["White oxford shirt", "navy chinos", "white shirt"], wardrobe);
    expect(out.map((piece) => piece.garment?.id ?? null)).toEqual(["1", "2", null]);
  });
});

describe("extractLink (shared product messages)", () => {
  test("finds the link inside a share message and drops trailing punctuation", () => {
    expect(extractLink("Hey, look what I found on Myntra! https://myntr.it/AbC12.")).toBe("https://myntr.it/AbC12");
    expect(extractLink("Check this out (https://www.amazon.in/dp/B0XYZ?th=1)")).toBe("https://www.amazon.in/dp/B0XYZ?th=1");
  });
  test("adds the scheme when the app left it off", () => {
    expect(extractLink("look amzn.in/d/3xYz9 nice")).toBe("https://amzn.in/d/3xYz9");
  });
  test("a bare link comes back unchanged; text with no link gives null", () => {
    expect(extractLink("https://shop.com/item/42")).toBe("https://shop.com/item/42");
    expect(extractLink("just a nice shirt, no link")).toBeNull();
  });
});

describe("estimated draping percentage", () => {
  test("rises with time, about 80% at the typical time, never claims 100", () => {
    expect(estimatedPercent(0)).toBe(1);
    expect(estimatedPercent(10)).toBeLessThan(estimatedPercent(20));
    expect(estimatedPercent(40)).toBe(80);
    expect(estimatedPercent(10_000)).toBe(99);
  });
});
