/** Poses and close-ups: what each shot can take, and how they're counted. */
import { describe, expect, test } from "bun:test";

import { fitsShot, isCloseUp, isExtraShot } from "../../src/lib/body-shots";

describe("body shots", () => {
  test("a full-body or posed shot takes anything", () => {
    expect(fitsShot(null, "tops")).toBe(true);
    expect(fitsShot("Hand on waist", "bottoms")).toBe(true);
    expect(fitsShot("Rate my outfit", "dresses")).toBe(true);
  });

  test("a close-up takes only what is in frame", () => {
    expect(fitsShot("Close-up: face", "jewellery")).toBe(true);
    expect(fitsShot("Close-up: face", "eyewear")).toBe(true);
    expect(fitsShot("Close-up: face", "tops")).toBe(false);
    expect(fitsShot("Close-up: wrist", "watches")).toBe(true);
    expect(fitsShot("Close-up: wrist", "footwear")).toBe(false);
    expect(fitsShot("Close-up: feet", "footwear")).toBe(true);
    expect(fitsShot("Close-up: feet", "bags")).toBe(false);
  });

  test("old labels count as full-body shots, not extras", () => {
    expect(isExtraShot(null)).toBe(false);
    expect(isExtraShot("Rate my outfit")).toBe(false);
    expect(isExtraShot("Walking")).toBe(true);
    expect(isExtraShot("Close-up: feet")).toBe(true);
    expect(isCloseUp("Walking")).toBe(false);
    expect(isCloseUp("Close-up: wrist")).toBe(true);
  });
});
