/** Outfit roulette ranks fits by the wearer's colouring and past scores. */
import { describe, expect, test } from "bun:test";

import { fitScore, pickFit } from "../../src/lib/studio-feed";
import type { Garment } from "../../src/lib/wardrobe.server";

const piece = (id: string, category: string, name: string, colour: string) =>
  ({ id, category, name, colour, is_favourite: false, occasion: null }) as unknown as Garment;

const whiteTee = piece("t1", "tops", "T shirt", "White");
const oliveShirt = piece("t2", "tops", "Olive shirt", "Olive");
const whiteTrousers = piece("b1", "bottoms", "White straight-leg trousers", "White");
const creamTrousers = piece("b2", "bottoms", "Cream trousers", "Cream");
const ctx = { flatter: ["#556B2F"], avoid: ["#FFFFFF"], ratings: [] };

describe("fit score", () => {
  test("white head to toe on someone told to avoid white scores below olive and cream", () => {
    expect(fitScore([whiteTee, whiteTrousers], ctx)).toBeLessThan(fitScore([oliveShirt, creamTrousers], ctx));
  });

  test("a low past rating sinks the same clothes", () => {
    const plain = { flatter: [], avoid: [], ratings: [] };
    const rated = { ...plain, ratings: [{ ids: ["t2", "b2"], score: 4 }] };
    expect(fitScore([oliveShirt, creamTrousers], rated)).toBeLessThan(fitScore([oliveShirt, creamTrousers], plain));
  });

  test("roulette never lands on the 4/10 fit when a better one exists", () => {
    const wardrobe = [whiteTee, oliveShirt, whiteTrousers, creamTrousers];
    const rated = { ...ctx, ratings: [{ ids: ["t1", "b1"], score: 4 }] };
    for (let seed = 1; seed <= 40; seed++) {
      const ids = pickFit(wardrobe, seed, null, rated).map((p) => p.id).sort().join("+");
      expect(ids).not.toBe("b1+t1");
    }
  });
});
