/** Pure helpers behind the colour chips, shop links and stylist piece matching. */
import { describe, expect, test } from "bun:test";

import { palettePairings, parseShade, shopUrl } from "../../src/lib/colour-shades";
import { matchPieces } from "../../src/lib/match-garments";
import type { Garment } from "../../src/lib/wardrobe.server";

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
