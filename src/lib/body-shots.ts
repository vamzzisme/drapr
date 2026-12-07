/**
 * What a body shot shows, kept in `body_photos.label`. A pose is a real photo
 * of the wearer posing, so drapes keep their own hands and body (no generated
 * pose). A close-up gives small accessories enough pixels to look worn.
 * A fixed list: free text would let anyone label any photo anything.
 */
export const POSES = [
  "Hand on waist",
  "Hand in pocket",
  "Arms crossed",
  "Walking",
  "Over the shoulder",
  "Sitting",
] as const;

/**
 * Close-ups and the categories that can go on each. Only the face: wrists and
 * feet are cut from the full-body shot (see regionOf), but earrings and glasses
 * need more pixels than a full-length photo has.
 */
export const CLOSE_UPS = {
  "Close-up: face": ["eyewear", "jewellery", "caps"],
} as const satisfies Record<string, readonly string[]>;

export type ShotLabel = (typeof POSES)[number] | keyof typeof CLOSE_UPS;
export const SHOT_LABELS = [...POSES, ...Object.keys(CLOSE_UPS)] as [ShotLabel, ...ShotLabel[]];

/** Full-body shots are capped apart from poses and close-ups. */
export const MAX_FULL_SHOTS = 2;
export const MAX_EXTRA_SHOTS = 6;

/** A pose or close-up, as opposed to a full-body shot. */
export function isExtraShot(label: string | null | undefined): boolean {
  return !!label && (SHOT_LABELS as string[]).includes(label);
}

export function isCloseUp(label: string | null | undefined): label is keyof typeof CLOSE_UPS {
  return !!label && label in CLOSE_UPS;
}

/** Whether a piece can be draped on a shot: anything on a full-body shot, only what belongs in frame on a close-up. */
export function fitsShot(label: string | null | undefined, category: string): boolean {
  return !isCloseUp(label) || (CLOSE_UPS[label] as readonly string[]).includes(category);
}

/** What a close-up takes, for hints and errors. */
export function closeUpHint(label: keyof typeof CLOSE_UPS): string {
  return {
    "Close-up: face": "A face close-up takes glasses, earrings, necklaces and caps.",
  }[label];
}

/** Parts of a full-body shot that get their own close-up of the extras worn there. */
export type Region = "face" | "wrist" | "feet";
export const REGIONS: Region[] = ["face", "wrist", "feet"];

/** Where an extra is worn, or null when the full render shows it well enough (bags, belts). */
export function regionOf(piece: { category: string; name?: string | null }): Region | null {
  const name = (piece.name ?? "").toLowerCase();
  if (piece.category === "footwear") return "feet";
  if (piece.category === "watches") return "wrist";
  if (piece.category === "eyewear" || piece.category === "caps") return "face";
  if (piece.category === "jewellery") {
    if (/anklet|payal/.test(name)) return "feet";
    if (/bracelet|bangle|kada|\brings?\b|cuff/.test(name)) return "wrist";
    return "face";
  }
  return null;
}
