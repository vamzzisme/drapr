import { describe, expect, test } from "bun:test";

import { clothColour } from "../../src/lib/cloth-colour";
import { KEEP_LIGHT, kleinPrompt } from "../../src/lib/tryon/providers.server";

/** A 40x40 picture: white backdrop with vertical bands of colour inside it. */
function picture(...bands: number[][]) {
  const pixels = new Uint8Array(40 * 40 * 4).fill(255);
  for (let y = 4; y < 36; y += 1)
    for (let x = 4; x < 36; x += 1) {
      const band = bands[Math.floor(((x - 4) / 32) * bands.length)]!;
      for (let c = 0; c < 3; c += 1) pixels[(y * 40 + x) * 4 + c] = band[c]!;
    }
  return pixels;
}
const green = [142, 178, 136];
const maroon = [90, 20, 45];

describe("cloth colour measured from the photo", () => {
  test("the tag picks which colour is the cloth; the value is the photo's", () => {
    expect(clothColour(picture(maroon, maroon, green), 40, 40, "green")).toBe("#8eb288");
  });
  test("two shades of one hue give both", () => {
    expect(clothColour(picture([173, 81, 80], [228, 140, 130]), 40, 40, "pink")).toMatch(/^#\w{6} and #\w{6}$/);
  });
  test("no value rather than a doubtful one", () => {
    expect(clothColour(picture(maroon), 40, 40, "green")).toBeNull();
    expect(clothColour(picture([200, 200, 205]), 40, 40, "white")).toBeNull();
    expect(clothColour(picture(green, maroon), 40, 40, "gold and green")).toBeNull();
    expect(clothColour(picture(green), 40, 40, null)).toBeNull();
  });
  test("the drape prompt carries it, and always asks for the photo's own light", () => {
    const piece = { id: "a", url: "", description: "kurta set", slot: "full" as const };
    expect(kleinPrompt([{ ...piece, cloth: "#8eb288" }])).toContain("stay exactly #8eb288");
    expect(kleinPrompt([piece])).not.toContain("stay exactly");
    expect(kleinPrompt([piece])).toContain(KEEP_LIGHT);
  });
});
