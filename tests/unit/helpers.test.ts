/** Pure helpers behind the colour chips, shop links and stylist piece matching. */
import { describe, expect, test } from "bun:test";

import { palettePairings, parseShade, shopUrl } from "../../src/lib/colour-shades";
import { matchPieces } from "../../src/lib/match-garments";
import type { Garment } from "../../src/lib/wardrobe.server";
import { extractLink } from "../../src/lib/utils";
import { estimatedPercent } from "../../src/components/atelier/restyle-canvas";
import { alignFaces, distinctFaces, matchingFace, wearerFace, type Face } from "../../src/lib/face-paste";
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

describe("face paste", () => {
  const size = { w: 768, h: 1024 };
  /** A square face whose eyes sit 30% / 70% across and 40% down its box. */
  const face = (x: number, y: number, w: number, score = 0.95): Face => ({
    x, y, w, h: w, score,
    eyes: [{ x: x + w * 0.3, y: y + w * 0.4 }, { x: x + w * 0.7, y: y + w * 0.4 }],
  });

  test("scales and moves the original face onto the render's face, eye to eye", () => {
    const fit = alignFaces(face(450, 168, 204), face(329, 121, 151), size)!;
    expect(fit.scale).toBeCloseTo(151 / 204);
    expect(fit.dx + fit.scale * (450 + 102)).toBeCloseTo(329 + 75.5);
    expect(fit.dy + fit.scale * (168 + 204 * 0.4)).toBeCloseTo(121 + 151 * 0.4);
  });
  test("refuses faces that don't plausibly match", () => {
    expect(alignFaces(face(0, 0, 200), face(0, 0, 20), size)).toBeNull();
    expect(alignFaces(face(0, 0, 100), { ...face(0, 0, 100), h: 160 }, size)).toBeNull();
  });
  test("picks the wearer, not a bystander, and finds them again in the render", () => {
    const photo = { w: 1000, h: 1400 };
    const wearer = face(400, 300, 120);
    const bystander = face(800, 250, 40, 0.98);
    expect(wearerFace([bystander, wearer])).toBe(wearer);
    // Weak guesses only: the surest one.
    expect(wearerFace([face(0, 0, 200, 0.55), face(10, 10, 50, 0.6)])?.score).toBe(0.6);
    const renderWearer = face(310, 230, 95);
    const renderBystander = face(620, 190, 30);
    expect(matchingFace([renderBystander, renderWearer], wearer, photo, size)).toBe(renderWearer);
    expect(matchingFace([renderBystander], wearer, photo, size)).toBeNull();
  });
  test("the same face found in several tiles counts once", () => {
    expect(distinctFaces([face(100, 100, 80, 0.7), face(104, 98, 82, 0.9), face(500, 100, 80)])).toHaveLength(2);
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
