import type { Garment } from "./wardrobe.server";

const STOP = new Set([
  "the", "a", "an", "and", "with", "of", "in", "on", "your", "my", "pair", "piece",
]);

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** Scores how well a wardrobe garment matches a stylist's free-text piece name. */
function score(piece: string, garment: Garment): number {
  const pieceText = piece.toLowerCase();
  const name = garment.name.toLowerCase();
  if (pieceText === name) return 100;
  if (pieceText.includes(name) || name.includes(pieceText)) return 80;

  const pieceTokens = tokens(piece);
  const garmentTokens = new Set([
    ...tokens(garment.name),
    ...tokens(garment.colour ?? ""),
    ...tokens(garment.brand ?? ""),
    ...tokens(garment.category),
  ]);
  if (pieceTokens.length === 0) return 0;
  const hits = pieceTokens.filter((token) => garmentTokens.has(token)).length;
  return (hits / pieceTokens.length) * 60;
}

export type MatchedPiece = {
  label: string;
  garment: Garment | null;
};

/** Resolves stylist piece labels to real wardrobe garments, never reusing one twice. */
export function matchPieces(pieces: string[], garments: Garment[]): MatchedPiece[] {
  const used = new Set<string>();
  return pieces.map((label) => {
    let best: Garment | null = null;
    let bestScore = 0;
    for (const garment of garments) {
      if (used.has(garment.id)) continue;
      const value = score(label, garment);
      if (value > bestScore) {
        bestScore = value;
        best = garment;
      }
    }
    if (best && bestScore >= 30) {
      used.add(best.id);
      return { label, garment: best };
    }
    return { label, garment: null };
  });
}
