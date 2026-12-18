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
