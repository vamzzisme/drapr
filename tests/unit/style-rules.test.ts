/** The hard fashion rules, and the code-built suggestions that must obey them. */
import { describe, expect, test } from "bun:test";

import { garmentCategory, ruleBreaks, traditionOf } from "../../src/lib/style-rules";
import { buildStudioFeed, rollFit } from "../../src/lib/studio-feed";
import type { Garment } from "../../src/lib/wardrobe.server";

const p = (name: string, category: string, fit_for = "unisex") => ({ name, category, fit_for });

describe("ruleBreaks", () => {
  test("a kurta never goes with chinos, joggers or shorts", () => {
    expect(ruleBreaks([p("White cotton kurta", "tops", "men"), p("Beige chinos", "bottoms")])).toHaveLength(1);
    expect(ruleBreaks([p("Kurta", "tops"), p("Grey joggers", "bottoms")])).toHaveLength(1);
    expect(ruleBreaks([p("Kurti", "tops", "women"), p("Denim shorts", "bottoms")])).toHaveLength(1);
  });

  test("a kurta with churidar or jeans passes; a women's kurti with trousers passes", () => {
    expect(ruleBreaks([p("White cotton kurta", "tops"), p("Ivory churidar", "bottoms")])).toEqual([]);
    expect(ruleBreaks([p("Short kurta", "tops"), p("Dark straight jeans", "bottoms")])).toEqual([]);
    expect(ruleBreaks([p("Printed kurti", "tops", "women"), p("Straight trousers", "bottoms")])).toEqual([]);
  });

  test("sherwani, dresses, two bottoms and formality clashes", () => {
    expect(ruleBreaks([p("Gold sherwani", "outerwear"), p("Black trousers", "bottoms")])).toHaveLength(1);
    expect(ruleBreaks([p("Gold sherwani", "outerwear"), p("Churidar", "bottoms"), p("White sneakers", "footwear")])).toHaveLength(1);
    expect(ruleBreaks([p("Floral midi dress", "dresses"), p("Blue jeans", "bottoms")]).length).toBeGreaterThan(0);
    expect(ruleBreaks([p("Silk saree", "dresses"), p("Gold heels", "footwear"), p("Jhumkas", "jewellery")])).toEqual([]);
    expect(ruleBreaks([p("Pink anarkali", "dresses", "women"), p("Churidar", "bottoms", "women")])).toHaveLength(1);
    expect(ruleBreaks([p("Pink anarkali", "dresses", "women"), p("Short jacket", "outerwear", "women")])).toHaveLength(1);
    expect(ruleBreaks([p("Floral midi dress", "dresses", "women"), p("Silk top", "tops", "women")])).toHaveLength(1);
    expect(ruleBreaks([p("Jeans", "bottoms"), p("Chinos", "bottoms")])).toHaveLength(1);
    expect(ruleBreaks([p("Navy blazer", "outerwear"), p("Track pants", "bottoms")])).toHaveLength(1);
    expect(ruleBreaks([p("Oxford shirt", "tops"), p("Navy chinos", "bottoms"), p("Brown loafers", "footwear")])).toEqual([]);
  });

  test("a dress filed under tops still covers the legs; cuts don't mix", () => {
    expect(ruleBreaks([p("Floral midi dress", "tops", "women"), p("Black trousers", "bottoms", "women")]).length).toBeGreaterThan(0);
    expect(ruleBreaks([p("White dress shirt", "tops", "men"), p("Navy chinos", "bottoms", "men")])).toEqual([]);
    expect(ruleBreaks([p("Lace blouse", "tops", "women"), p("Beige chinos", "bottoms", "men")])).toHaveLength(1);
    expect(ruleBreaks([p("Lace blouse", "tops", "women"), p("Wide jeans", "bottoms")])).toEqual([]);
  });

  test("the tagger's category is corrected for one-pieces filed as tops", () => {
    expect(garmentCategory("Pink anarkali kurta", "tops")).toBe("dresses");
    expect(garmentCategory("Floral shirt dress", "tops")).toBe("dresses");
    expect(garmentCategory("Denim jumpsuit", "outerwear")).toBe("dresses");
    expect(garmentCategory("Banarasi silk saree", "tops")).toBe("dresses");
    expect(garmentCategory("White dress shirt", "tops")).toBe("tops");
    expect(garmentCategory("Cotton kurta", "tops")).toBe("tops");
    expect(garmentCategory("Wrap dress", "bottoms")).toBe("bottoms");
  });

  test("tradition reads from the name", () => {
    expect(traditionOf(p("Maroon silk kurta", "tops"))).toBe("indian");
    expect(traditionOf(p("Oxford shirt", "tops"))).toBe("western");
    expect(traditionOf(p("Steel watch", "watches"))).toBeNull();
  });
});

describe("code-built outfits obey the rules", () => {
  const g = (id: string, name: string, category: string, extra: Partial<Garment> = {}) =>
    ({ id, name, category, fit_for: "men", occasion: "casual", is_favourite: false, created_at: id, ...extra }) as Garment;
  const wardrobe = [
    g("1", "White cotton kurta", "tops"),
    g("2", "Beige chinos", "bottoms"),
    g("3", "Ivory churidar", "bottoms"),
    g("4", "Oxford shirt", "tops"),
  ];

  test("studio pairs give the kurta its churidar, never the chinos", () => {
    const pairs = buildStudioFeed(wardrobe, []).pairs;
    const kurta = pairs.find((pair) => pair.top.id === "1");
    expect(kurta?.bottom?.id).toBe("3");
    for (const pair of pairs) expect(ruleBreaks([pair.top, ...(pair.bottom ? [pair.bottom] : [])])).toEqual([]);
  });

  test("a kurta with only chinos on the rail gets no pair", () => {
    const pairs = buildStudioFeed([wardrobe[0]!, wardrobe[1]!], []).pairs;
    expect(pairs).toEqual([]);
  });

  test("shuffle never rolls a broken outfit", () => {
    for (let seed = 0; seed < 200; seed++) expect(ruleBreaks(rollFit(wardrobe, seed))).toEqual([]);
  });
});
