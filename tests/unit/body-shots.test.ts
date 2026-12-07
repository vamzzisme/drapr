/** Poses, the face close-up, and the close-ups cut from a full-body shot. */
import { describe, expect, test } from "bun:test";

import { regionsFrom } from "../../src/lib/body-regions";
import { fitsShot, isCloseUp, isExtraShot, regionOf } from "../../src/lib/body-shots";

describe("body shots", () => {
  test("a full-body or posed shot takes anything", () => {
    expect(fitsShot(null, "tops")).toBe(true);
    expect(fitsShot("Hand on waist", "bottoms")).toBe(true);
    expect(fitsShot("Rate my outfit", "dresses")).toBe(true);
  });

  test("a face close-up takes only what is in frame", () => {
    expect(fitsShot("Close-up: face", "jewellery")).toBe(true);
    expect(fitsShot("Close-up: face", "eyewear")).toBe(true);
    expect(fitsShot("Close-up: face", "tops")).toBe(false);
    expect(fitsShot("Close-up: face", "footwear")).toBe(false);
  });

  test("old labels count as full-body shots, not extras", () => {
    expect(isExtraShot(null)).toBe(false);
    expect(isExtraShot("Rate my outfit")).toBe(false);
    expect(isExtraShot("Walking")).toBe(true);
    expect(isExtraShot("Close-up: face")).toBe(true);
    expect(isCloseUp("Walking")).toBe(false);
    expect(isCloseUp("Close-up: wrist")).toBe(false);
  });

  test("each extra is shown up close where it is worn", () => {
    expect(regionOf({ category: "footwear", name: "Brown loafers" })).toBe("feet");
    expect(regionOf({ category: "watches", name: "Steel watch" })).toBe("wrist");
    expect(regionOf({ category: "jewellery", name: "Gold kada" })).toBe("wrist");
    expect(regionOf({ category: "jewellery", name: "Silver anklet" })).toBe("feet");
    expect(regionOf({ category: "jewellery", name: "Pearl jhumkas" })).toBe("face");
    expect(regionOf({ category: "eyewear", name: "Aviators" })).toBe("face");
    expect(regionOf({ category: "bags", name: "Tote" })).toBeNull();
    expect(regionOf({ category: "tops", name: "Shirt" })).toBeNull();
  });
});

describe("regions in a full-body shot", () => {
  // A standing person in a 1000 x 1400 photo, landmarks normalised 0-1.
  const person = () => {
    const marks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    const set = (i: number, x: number, y: number) => (marks[i] = { x, y, visibility: 0.9 });
    set(0, 0.5, 0.1);
    set(7, 0.54, 0.1);
    set(8, 0.46, 0.1);
    set(11, 0.6, 0.2);
    set(12, 0.4, 0.2);
    set(13, 0.65, 0.35);
    set(14, 0.35, 0.35);
    set(15, 0.66, 0.48);
    set(16, 0.34, 0.48);
    set(19, 0.67, 0.52);
    set(20, 0.33, 0.52);
    set(25, 0.55, 0.7);
    set(26, 0.45, 0.7);
    set(27, 0.55, 0.88);
    set(28, 0.45, 0.88);
    set(29, 0.55, 0.9);
    set(30, 0.45, 0.9);
    set(31, 0.57, 0.93);
    set(32, 0.43, 0.93);
    return marks;
  };

  test("finds face, wrist and feet, inside the photo", () => {
    const r = regionsFrom(person(), 1000, 1400);
    expect(r.feetInFrame).toBe(true);
    for (const box of [r.face, r.wrist, r.feet]) {
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.side).toBeLessThanOrEqual(1000);
      expect(box!.y + box!.side).toBeLessThanOrEqual(1400);
    }
    // The wrist box holds the left wrist (x 660, y 672).
    expect(r.wrist!.x).toBeLessThan(660);
    expect(r.wrist!.x + r.wrist!.side).toBeGreaterThan(660);
    expect(r.wrist!.y).toBeLessThan(672);
    expect(r.wrist!.y + r.wrist!.side).toBeGreaterThan(672);
  });

  test("a photo cut off at the knees has no feet", () => {
    const marks = person();
    for (const i of [27, 28, 29, 30, 31, 32]) marks[i] = { x: 0.5, y: 1.1, visibility: 0.2 };
    const r = regionsFrom(marks, 1000, 1400);
    expect(r.feetInFrame).toBe(false);
    expect(r.feet).toBeNull();
    expect(r.face).not.toBeNull();
  });
});
