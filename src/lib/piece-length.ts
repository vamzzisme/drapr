/** How long a piece's sleeves or legs are, so completing it doesn't invent full sleeves or full-length legs. */
export const PIECE_LENGTHS = {
  full: ["Full sleeves", "long sleeves reaching the wrists"],
  half: ["Half sleeves", "short sleeves ending above the elbow, NOT long sleeves"],
  sleeveless: ["Sleeveless", "no sleeves at all"],
  fullLength: ["Full length", "full-length legs reaching the ankles"],
  shorts: ["Shorts", "shorts ending above the knee, NOT full-length trousers"],
} as const;

export type PieceLength = keyof typeof PIECE_LENGTHS;

/** The length choices that fit a category; none for shoes and accessories. */
export function lengthChoices(category: string): PieceLength[] {
  if (["tops", "outerwear", "dresses"].includes(category)) return ["full", "half", "sleeveless"];
  if (category === "bottoms") return ["fullLength", "shorts"];
  return [];
}

/** A first guess from the piece's name; the person can change it. */
export function guessLength(name: string, category: string): PieceLength | null {
  const n = name.toLowerCase();
  const choices = lengthChoices(category);
  if (!choices.length) return null;
  if (category === "bottoms") return /\bshorts?\b|bermuda/.test(n) ? "shorts" : "fullLength";
  if (/sleeveless|tank|vest|camisole|\bcami\b|strappy|halter/.test(n)) return "sleeveless";
  if (/half[- ]?sleeve|short[- ]?sleeve|t-?shirt|\btee\b|polo/.test(n)) return "half";
  return "full";
}

/**
 * A photo made with "Complete this piece" is stored at
 * `garments/<id>.complete-<length>.<ext>`, so the piece remembers it was
 * completed and the sleeve or leg length it was completed with, with no extra
 * column. A new photo gets a new key, which forgets both, as it should.
 */
export const completedSuffix = (length?: PieceLength | null) => `.complete${length ? `-${length}` : ""}`;

const COMPLETED = /\.complete(?:-([a-zA-Z]+))?\.[a-z0-9]+$/;

/** Whether a stored photo was completed, and with what length; null when it wasn't. */
export function completionOf(key: string | null | undefined): { length: PieceLength | null } | null {
  const match = key ? COMPLETED.exec(key) : null;
  if (!match) return null;
  const length = match[1] && match[1] in PIECE_LENGTHS ? (match[1] as PieceLength) : null;
  return { length };
}

/** The length words the drape prompt and the styling choices read for a piece. */
export const lengthWords = (length: PieceLength | null | undefined) => (length ? PIECE_LENGTHS[length][1] : null);
