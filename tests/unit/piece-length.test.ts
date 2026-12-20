/** A completed piece remembers its sleeve or leg length, and the drape follows it. */
import { describe, expect, test } from "bun:test";

import { stylingKeys } from "../../src/lib/drape-styling";
import { completedSuffix, completionOf } from "../../src/lib/piece-length";

describe("completed pieces", () => {
  test("the stored photo's name carries the completion and its length", () => {
    expect(completionOf(`garments/abc${completedSuffix("half")}.png`)).toEqual({ length: "half" });
    expect(completionOf(`garments/abc${completedSuffix(null)}.webp`)).toEqual({ length: null });
    expect(completionOf("garments/abc.webp")).toBeNull();
    expect(completionOf(null)).toBeNull();
    // Its thumbnail is a different file and isn't read for this.
    expect(completionOf("garments/abc.complete-half.thumb.jpg")).toBeNull();
    // An unknown length reads as completed, length unknown.
    expect(completionOf("garments/abc.complete-elbow.png")).toEqual({ length: null });
  });

  test("a shirt completed with half sleeves gets no sleeves choice", () => {
    const chinos = { name: "Navy chinos", category: "bottoms" };
    expect(stylingKeys([{ name: "Checked shirt", category: "tops" }, chinos])).toEqual(["tuck", "sleeves", "hem"]);
    expect(stylingKeys([{ name: "Checked shirt", category: "tops", pieceLength: "half" }, chinos])).toEqual(["tuck", "hem"]);
    // The length chosen outranks a name that says otherwise.
    expect(stylingKeys([{ name: "Full sleeve shirt", category: "tops", pieceLength: "half" }, chinos])).toEqual(["tuck", "hem"]);
    expect(stylingKeys([{ name: "Linen shirt", category: "tops", pieceLength: "sleeveless" }, chinos])).toEqual(["tuck", "hem"]);
    // A tee completed with full sleeves can be rolled.
    expect(stylingKeys([{ name: "White tee", category: "tops", pieceLength: "full" }, chinos])).toEqual(["tuck", "sleeves", "hem"]);
    // Shorts have no hem to cuff.
    expect(stylingKeys([{ name: "Checked shirt", category: "tops" }, { name: "Denim jeans", category: "bottoms", pieceLength: "shorts" }])).toEqual(["tuck", "sleeves"]);
  });

  test("under an outer layer, the outer layer's length decides", () => {
    const shirt = { name: "Checked shirt", category: "tops" };
    expect(stylingKeys([shirt, { name: "Denim jacket", category: "outerwear", pieceLength: "half" }])).toEqual(["outer"]);
  });
});
