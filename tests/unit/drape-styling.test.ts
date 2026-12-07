/** Which ways of wearing apply to a pick, and when the finer model is used. */
import { describe, expect, test } from "bun:test";

import { applicableStyling, stylingKeys, stylingLines, wantsFineDetail } from "../../src/lib/drape-styling";

const p = (name: string, category: string) => ({ name, category });
const shirt = p("Oxford shirt", "tops");
const chinos = p("Navy chinos", "bottoms");

describe("drape styling", () => {
  test("a shirt and trousers can be tucked, rolled and cuffed", () => {
    expect(stylingKeys([shirt, chinos])).toEqual(["tuck", "sleeves", "hem"]);
    expect(stylingKeys([shirt, chinos, p("Denim jacket", "outerwear")])).toEqual(["tuck", "sleeves", "outer", "hem"]);
  });

  test("a kurta is never tucked, and a dress only belts", () => {
    expect(stylingKeys([p("White cotton kurta", "tops"), p("Churidar", "bottoms")])).not.toContain("tuck");
    expect(stylingKeys([p("Floral midi dress", "dresses")])).toEqual(["belt"]);
    expect(stylingKeys([p("Pink anarkali kurta", "tops")])).toEqual(["belt"]);
  });

  test("choices that don't fit the pick are dropped", () => {
    expect(applicableStyling({ tuck: "in", hem: "cuffed" }, [shirt])).toEqual({});
    expect(applicableStyling({ tuck: "in", belt: "belted" }, [shirt, chinos])).toEqual({ tuck: "in" });
    expect(stylingLines({ tuck: "half" })[0]).toContain("Only the front of the top is tucked");
  });

  test("the finer model: two or more choices, or extras on the face", () => {
    expect(wantsFineDetail({}, [shirt, chinos])).toBe(false);
    expect(wantsFineDetail({ tuck: "in" }, [shirt, chinos])).toBe(false);
    expect(wantsFineDetail({ tuck: "in", sleeves: "elbow" }, [shirt, chinos])).toBe(true);
    expect(wantsFineDetail({}, [shirt, p("Gold jhumkas", "jewellery")])).toBe(true);
    expect(wantsFineDetail({}, [shirt, p("Steel watch", "watches")])).toBe(false);
  });
});
