/** Which ways of wearing apply to a pick, and when the finer model is used. */
import { describe, expect, test } from "bun:test";

import { applicableStyling, naturalStyling, stylingByPiece, stylingChoices, stylingKeys, stylingLines, wantsFineDetail } from "../../src/lib/drape-styling";

const p = (name: string, category: string) => ({ name, category });
const shirt = p("Oxford shirt", "tops");
const chinos = p("Navy chinos", "bottoms");

describe("drape styling", () => {
  test("a shirt and trousers can be tucked, rolled and cuffed", () => {
    expect(stylingKeys([shirt, chinos])).toEqual(["tuck", "sleeves", "hem"]);
    expect(stylingKeys([shirt, chinos, p("Denim jacket", "outerwear")])).toEqual(["tuck", "sleeves", "outer", "hem"]);
  });

  test("Indian wear takes none of the western choices", () => {
    expect(stylingKeys([p("White cotton kurta", "tops"), p("Ivory churidar", "bottoms")])).toEqual([]);
    expect(stylingKeys([p("Printed kurti", "tops"), p("Straight palazzo pants", "bottoms")])).toEqual([]);
    expect(stylingKeys([p("Banarasi silk saree", "dresses")])).toEqual([]);
    expect(stylingKeys([p("Pink anarkali kurta", "tops")])).toEqual([]);
    expect(stylingKeys([p("Red bridal lehenga set", "dresses")])).toEqual([]);
    // A western shirt over a churidar still doesn't tuck into it.
    expect(stylingKeys([shirt, p("Ivory churidar", "bottoms")])).toEqual(["sleeves"]);
  });

  test("each garment type gets only what it can do", () => {
    // A tee tucks but its short sleeves don't roll.
    expect(stylingKeys([p("White graphic t-shirt", "tops"), p("Blue jeans", "bottoms")])).toEqual(["tuck", "hem"]);
    // Crop tops and sweatshirts don't tuck; joggers and skirts don't cuff.
    expect(stylingKeys([p("Ribbed crop top", "tops"), p("Pleated midi skirt", "bottoms")])).toEqual([]);
    expect(stylingKeys([p("Grey sweatshirt", "tops"), p("Black joggers", "bottoms")])).toEqual(["sleeves"]);
    // Long sleeves roll even on a tee or polo; a long kurta never does.
    expect(stylingKeys([p("Long-sleeve polo shirt", "tops"), chinos])).toEqual(["tuck", "sleeves", "hem"]);
    expect(stylingKeys([p("Graphic long sleeve t-shirt", "tops"), chinos])).toEqual(["tuck", "sleeves", "hem"]);
    expect(stylingKeys([p("Black embroidered long kurta", "tops"), p("Churidar", "bottoms")])).toEqual([]);
    expect(stylingKeys([p("T shirt", "tops"), chinos])).toEqual(["tuck", "hem"]);
    // No cuffing trousers under a kurta.
    expect(stylingKeys([p("Printed kurti", "tops", ), p("Straight trousers", "bottoms")])).toEqual([]);
    // A blouse tucks into a skirt.
    expect(stylingKeys([p("Silk blouse", "tops"), p("Pencil skirt", "bottoms")])).toEqual(["tuck", "sleeves"]);
    // A dress is worn as it is: no choices at all.
    expect(stylingKeys([p("Floral midi dress", "dresses")])).toEqual([]);
    expect(stylingKeys([p("Cotton kaftan dress", "dresses")])).toEqual([]);
  });

  test("outer layers: a Nehru jacket only opens or closes, a shawl takes nothing", () => {
    const nehru = stylingChoices([p("Cotton kurta", "tops"), p("Black Nehru jacket", "outerwear")]);
    expect(nehru).toEqual([{ key: "outer", options: ["open", "closed"], title: "Outer layer" }]);
    expect(stylingChoices([p("White tee", "tops"), p("Navy blazer", "outerwear")]).find((c) => c.key === "sleeves")?.title).toBe("Sleeves (outer layer)");
    expect(stylingKeys([p("Kurti", "tops"), p("Pashmina shawl", "outerwear")])).toEqual([]);
    // The blazer's sleeves are the ones you see, so they roll even over a tee.
    expect(stylingKeys([p("White tee", "tops"), p("Navy blazer", "outerwear"), chinos])).toEqual(["tuck", "sleeves", "outer", "hem"]);
  });

  test("choices that don't fit the pick are dropped", () => {
    expect(applicableStyling({ tuck: "in", hem: "cuffed" }, [shirt])).toEqual({});
    expect(applicableStyling({ tuck: "in", belt: "belted" }, [shirt, chinos])).toEqual({ tuck: "in" });
    // "On the shoulders" isn't offered for a Nehru jacket, so it's dropped.
    expect(applicableStyling({ outer: "shoulders" }, [p("Kurta", "tops"), p("Nehru jacket", "outerwear")])).toEqual({});
    expect(stylingLines({ tuck: "half" })[0]).toContain("Only the front of the top is tucked");
  });

  test("the finer model: two or more choices, or extras on the face", () => {
    expect(wantsFineDetail({}, [shirt, chinos])).toBe(false);
    expect(wantsFineDetail({ tuck: "in" }, [shirt, chinos])).toBe(false);
    expect(wantsFineDetail({ tuck: "in", sleeves: "elbow" }, [shirt, chinos])).toBe(false);
    const bomber = p("Navy bomber jacket", "outerwear");
    const line = stylingLines({ tuck: "out", outer: "open" }, [shirt, chinos, bomber])[0]!;
    expect(line).toContain("Only the inner");
    expect(line).toContain("navy bomber jacket is worn over it and is never tucked in");
    expect(wantsFineDetail({}, [shirt, p("Gold jhumkas", "jewellery")])).toBe(true);
    expect(wantsFineDetail({}, [shirt, p("Steel watch", "watches")])).toBe(false);
  });
});

describe("natural styling and per-piece lines", () => {
  const tee = p("White crew neck t-shirt", "tops");
  const trousers = p("Cream pleated linen trousers", "bottoms");
  const bomber = p("Navy blue bomber jacket", "outerwear");
  test("pre-selects how the pieces are made to be worn", () => {
    expect(naturalStyling([tee, trousers, bomber])).toEqual({ tuck: "out", sleeves: "down", outer: "open", hem: "full" });
    expect(naturalStyling([p("White formal shirt", "tops"), trousers]).tuck).toBe("out");
  });
  test("puts the tuck on the top's own line and adds nothing for what's already so", () => {
    const worn = stylingByPiece({ tuck: "out", outer: "open", hem: "full" }, [tee, trousers, bomber]);
    expect([...worn.keys()]).toEqual([tee.name]);
    expect(worn.get(tee.name)).toContain("UNTUCKED");
    expect(stylingLines({ outer: "open", sleeves: "down" }, [tee, trousers, bomber])).toEqual([]);
  });
});

describe("outer layer over the shoulders", () => {
  test("its sleeves aren't worn, so the sleeves choice goes back to the top", () => {
    const pieces = [p("White oxford shirt", "tops"), p("Grey wool overshirt jacket", "outerwear"), p("Blue jeans", "bottoms")];
    expect(stylingChoices(pieces).find((c) => c.key === "sleeves")?.title).toBe("Sleeves (outer layer)");
    expect(stylingChoices(pieces, { outer: "shoulders" }).find((c) => c.key === "sleeves")?.title).toBe("Sleeves");
    const tee = [p("White crew neck t-shirt", "tops"), p("Grey wool overshirt jacket", "outerwear")];
    expect(stylingKeys(tee)).toContain("sleeves");
    expect(stylingChoices(tee, { outer: "shoulders" }).map((c) => c.key)).not.toContain("sleeves");
    expect(applicableStyling({ outer: "shoulders", sleeves: "elbow" }, tee)).toEqual({ outer: "shoulders" });
    expect(stylingByPiece({ outer: "shoulders" }, tee).get("Grey wool overshirt jacket")).toContain("NOT in its sleeves");
  });
});

describe("a piece completed with a length", () => {
  test("half sleeves or sleeveless: no sleeves choice; shorts: no hem choice", () => {
    const shirt = { name: "Beige striped casual shirt", category: "tops" };
    const chinos = { name: "Khaki chinos", category: "bottoms" };
    expect(stylingKeys([shirt, chinos])).toContain("sleeves");
    expect(stylingKeys([{ ...shirt, pieceLength: "half" }, chinos])).not.toContain("sleeves");
    expect(stylingKeys([{ ...shirt, pieceLength: "sleeveless" }, chinos])).not.toContain("sleeves");
    expect(stylingKeys([shirt, { ...chinos, pieceLength: "shorts" }])).not.toContain("hem");
  });
});
