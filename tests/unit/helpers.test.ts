/** Pure helpers behind the colour chips, shop links and stylist piece matching. */
import { describe, expect, test } from "bun:test";

import { palettePairings, parseShade, shopUrl } from "../../src/lib/colour-shades";
import { matchPieces } from "../../src/lib/match-garments";
import type { Garment } from "../../src/lib/wardrobe.server";
import { extractLink } from "../../src/lib/utils";
import { estimatedPercent } from "../../src/components/atelier/restyle-canvas";
import { garmentRegion } from "../../src/lib/background-removal";
import { cleanBrand } from "../../src/lib/brand";
import { cleanKey, isMarked, MARKED } from "../../src/lib/marked";
import { distinctFaces, fitFaces, matchingFace, wearerFace, type Face } from "../../src/lib/face-paste";
import { allowanceOf, COST, DAILY_UNITS } from "../../src/lib/allowance";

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

  test("lines faces up with scale, tilt and shift, and says how well", () => {
    const from = [{ x: 100, y: 100 }, { x: 160, y: 100 }, { x: 130, y: 160 }, { x: 130, y: 130 }];
    // Half size, turned 10 degrees, moved.
    const r = (10 * Math.PI) / 180;
    const to = from.map((p) => ({
      x: 0.5 * (p.x * Math.cos(r) - p.y * Math.sin(r)) + 300,
      y: 0.5 * (p.x * Math.sin(r) + p.y * Math.cos(r)) + 40,
    }));
    const fit = fitFaces(from, to);
    expect(fit.scale).toBeCloseTo(0.5);
    expect(fit.degrees).toBeCloseTo(10);
    expect(fit.error).toBeLessThan(1e-6);
    // A face that doesn't match lands badly.
    expect(fitFaces(from, [to[0]!, to[2]!, to[1]!, to[3]!]).error).toBeGreaterThan(5);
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

describe("daily allowance", () => {
  test("holds about 8 drapes, and tags and stylist messages come out of the same budget", () => {
    expect(allowanceOf({ drapes: 0, specialDrapes: 0, tags: 0, stylist: 0, completes: 0 }).drapesLeft).toBe(8);
    const busy = allowanceOf({ drapes: 5, specialDrapes: 1, tags: 10, stylist: 6, completes: 0 });
    expect(busy.used).toBe(5 * COST.drape + COST.specialDrape + 10 + 6);
    expect(busy.drapesLeft).toBe(Math.floor((DAILY_UNITS - busy.used) / COST.drape));
    expect(allowanceOf({ drapes: 9, specialDrapes: 0, tags: 0, stylist: 0, completes: 0 }).drapesLeft).toBe(0);
  });
  test("a completed piece costs half a drape", () => {
    expect(COST.complete * 2).toBe(COST.drape);
    expect(allowanceOf({ drapes: 0, specialDrapes: 0, tags: 0, stylist: 0, completes: 2 }).used).toBe(COST.drape);
  });
});

describe("shop names from links", () => {
  test("drop www. and domain endings, keep real brand casing", () => {
    expect(cleanBrand("myntra.com")).toBe("Myntra");
    expect(cleanBrand("www.ajio.com")).toBe("Ajio");
    expect(cleanBrand("nykaa.in")).toBe("Nykaa");
    expect(cleanBrand("shop.snitch.co.in")).toBe("Snitch");
    expect(cleanBrand("Veirdo | Shop Online")).toBe("Veirdo");
    expect(cleanBrand("H&M")).toBe("H&M");
    expect(cleanBrand("Levi's")).toBe("Levi's");
    expect(cleanBrand("  ")).toBeNull();
  });
});

describe("garment cut-out region", () => {
  /** Box blur standing in for the canvas blur filter. */
  const boxBlur = (mask: ArrayLike<number>, w: number, h: number, radius: number) => {
    const r = Math.max(1, Math.round(radius));
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        let n = 0;
        for (let dy = -r; dy <= r; dy += 1)
          for (let dx = -r; dx <= r; dx += 1) {
            const yy = y + dy;
            const xx = x + dx;
            if (yy < 0 || yy >= h || xx < 0 || xx >= w) continue;
            sum += mask[yy * w + xx]!;
            n += 1;
          }
        out[y * w + x] = sum / n;
      }
    return out;
  };

  test("fills the small holes the clothes model leaves and drops nothing far outside", () => {
    const w = 200;
    const h = 200;
    const mask = new Uint8ClampedArray(w * h);
    // A garment square from 50 to 150, with a 3px hole in the middle.
    for (let y = 50; y < 150; y += 1) for (let x = 50; x < 150; x += 1) mask[y * w + x] = 255;
    for (let y = 99; y < 102; y += 1) for (let x = 99; x < 102; x += 1) mask[y * w + x] = 0;
    const region = garmentRegion([mask], w, h, boxBlur);
    expect(region[100 * w + 100]).toBeGreaterThan(200); // the hole is filled
    expect(region[10 * w + 10]).toBe(0); // far outside stays out
    expect(region[100 * w + 60]).toBeGreaterThan(200); // inside stays in
  });
});

describe("marked results", () => {
  test("the clean render sits beside its marked copy", () => {
    const marked = `tryon/abc.png${MARKED}`;
    expect(isMarked(marked)).toBe(true);
    expect(cleanKey(marked)).toBe("tryon/abc.png");
    expect(isMarked("tryon/abc.png")).toBe(false);
    expect(cleanKey("tryon/abc.png")).toBe("tryon/abc.png");
    expect(cleanKey(null)).toBe(null);
  });
});

describe("Spin a fit (rollFit)", () => {
  const g = (id: string, category: string) => ({ id, category }) as unknown as Garment;
  const wardrobe = [g("t1", "tops"), g("b1", "bottoms"), g("d1", "dresses"), g("w1", "watches")];

  test("never pairs a dress with a top or bottoms, and is the same for the same seed", async () => {
    const { rollFit } = await import("../../src/lib/studio-feed");
    for (let seed = 1; seed < 200; seed++) {
      const cats = rollFit(wardrobe, seed).map((piece) => piece.category);
      if (cats.includes("dresses")) expect(cats.some((c) => c === "tops" || c === "bottoms")).toBe(false);
      else expect(cats).toEqual(expect.arrayContaining(["tops", "bottoms"]));
    }
    expect(rollFit(wardrobe, 42)).toEqual(rollFit(wardrobe, 42));
  });

  test("the shuffle button (seed + 1) gives a different fit", async () => {
    const { rollFit } = await import("../../src/lib/studio-feed");
    const tops = Array.from({ length: 6 }, (_, i) => g(`t${i}`, "tops"));
    const bottoms = Array.from({ length: 6 }, (_, i) => g(`b${i}`, "bottoms"));
    const ids = (seed: number) => rollFit([...tops, ...bottoms], seed).map((piece) => piece.id).join();
    const fits = new Set(Array.from({ length: 10 }, (_, roll) => ids(20_000 * 97 + roll)));
    expect(fits.size).toBeGreaterThan(5);
  });
});

describe("Quick picks (stylesOf, rollFit with a style)", () => {
  const g = (id: string, category: string, name: string, occasion = "casual") =>
    ({ id, category, name, occasion }) as unknown as Garment;

  test("sorts pieces into styles by name and occasion", async () => {
    const { stylesOf } = await import("../../src/lib/studio-feed");
    expect(stylesOf(g("a", "tops", "Embroidered black kurta"))).toEqual(["ethnic"]);
    expect(stylesOf(g("b", "tops", "Graphic oversized tee"))).toContain("streetwear");
    expect(stylesOf(g("c", "tops", "Linen shirt", "work"))).toEqual(["formal"]);
    expect(stylesOf(g("d", "tops", "Linen shirt"))).toEqual(["casual"]);
  });

  test("a style picks its top, and falls back when it has none", async () => {
    const { rollFit } = await import("../../src/lib/studio-feed");
    const wardrobe = [g("k", "tops", "Black kurta"), g("s", "tops", "Plain shirt"), g("b", "bottoms", "Trousers")];
    for (let seed = 1; seed < 30; seed++) expect(rollFit(wardrobe, seed, "ethnic")[0].id).toBe("k");
    expect(rollFit(wardrobe, 3, "streetwear").length).toBe(2);
  });
});

import { guessLength, lengthChoices } from "../../src/lib/piece-length";
describe("piece length for completing a piece", () => {
  test("guesses from the name and only offers what fits", () => {
    expect(guessLength("White crew neck t-shirt", "tops")).toBe("half");
    expect(guessLength("Red striped casual shirt", "tops")).toBe("full");
    expect(guessLength("Black tank top", "tops")).toBe("sleeveless");
    expect(guessLength("Beige cargo shorts", "bottoms")).toBe("shorts");
    expect(guessLength("Blue denim jeans", "bottoms")).toBe("fullLength");
    expect(guessLength("Burgundy sneakers", "footwear")).toBeNull();
    expect(lengthChoices("bottoms")).toEqual(["fullLength", "shorts"]);
  });
});

import { withoutColours } from "../../src/lib/studio-feed";
describe("drape prompts leave colour to the picture", () => {
  test("colour words come out of a piece's name, fabric and type stay", () => {
    expect(withoutColours("Beige striped casual shirt")).toBe("striped casual shirt");
    expect(withoutColours("Light blue oxford shirt")).toBe("oxford shirt");
    expect(withoutColours("Blue denim jeans")).toBe("denim jeans");
    expect(withoutColours("Black-and-white checked shirt")).toBe("checked shirt");
    expect(withoutColours("Tank top")).toBe("Tank top");
    expect(withoutColours("Red")).toBe("Red");
  });
});
