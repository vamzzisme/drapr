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

/** Close-ups and the categories that can go on each. */
export const CLOSE_UPS = {
  "Close-up: face": ["eyewear", "jewellery", "caps"],
  "Close-up: wrist": ["watches", "jewellery"],
  "Close-up: feet": ["footwear"],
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
    "Close-up: wrist": "A wrist close-up takes watches, bracelets and rings.",
    "Close-up: feet": "A feet close-up takes shoes.",
  }[label];
}
