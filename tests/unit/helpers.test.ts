/** Pure helpers behind the colour chips, shop links and stylist piece matching. */
import { describe, expect, test } from "bun:test";

import { palettePairings, parseShade, shopUrl } from "../../src/lib/colour-shades";
import { matchPieces } from "../../src/lib/match-garments";
import type { Garment } from "../../src/lib/wardrobe.server";
import { extractLink } from "../../src/lib/utils";
import { estimatedPercent } from "../../src/components/atelier/restyle-canvas";
import { alignFaces } from "../../src/lib/face-paste";
import { dailyCap } from "../../src/lib/render-cap.server";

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

describe("face paste alignment", () => {
  const size = { w: 768, h: 1024 };
  test("scales and moves the original face onto the render's face", () => {
    const fit = alignFaces({ x: 450, y: 168, w: 204, h: 204 }, { x: 329, y: 121, w: 151, h: 151 }, size)!;
    expect(fit.scale).toBeCloseTo(151 / 204);
    // The original face centre lands on the render face centre.
    expect(fit.dx + fit.scale * (450 + 102)).toBeCloseTo(329 + 75.5);
    expect(fit.dy + fit.scale * (168 + 102)).toBeCloseTo(121 + 75.5);
  });
  test("refuses faces that don't plausibly match", () => {
    expect(alignFaces({ x: 0, y: 0, w: 200, h: 200 }, { x: 0, y: 0, w: 20, h: 20 }, size)).toBeNull();
    expect(alignFaces({ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 100, h: 160 }, size)).toBeNull();
  });
});

describe("daily try-on cap", () => {
  test("shares the free renders among active accounts, within 3 to 15 each", () => {
    expect(dailyCap(1)).toBe(15);
    expect(dailyCap(5)).toBe(13);
    expect(dailyCap(20)).toBe(3);
    expect(dailyCap(0)).toBe(15);
  });
});
