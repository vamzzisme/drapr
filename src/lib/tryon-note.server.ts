import { chatJson, resolveChatTarget } from "./ai-chat.server";

export type FitNotePiece = {
  id: string;
  name: string;
  brand: string | null;
  colour: string | null;
  category: string;
  acquisition: string;
  price: number | null;
  currency: string | null;
};

export type FitNote = {
  overall: string | null;
  pieces: Record<string, string>;
};

const SYSTEM = `You are a personal stylist writing captions under a virtual try-on.
Reply with a single JSON object and nothing else.
Shape: {"overall":string,"pieces":{"<piece id>":string}}
- overall: one sentence on how the whole fit reads on this client.
- pieces: one line per piece id supplied. For pieces the client already owns, talk styling and pairing. For wishlist pieces (imported from a shop), say plainly whether it is worth buying for them.
- Reference colouring, proportion or fit when the client's details allow it.
- Every line under 140 characters, second person, no markdown, no emoji.`;

/** Writes the short styling lines shown under a rendered fit. Best-effort. */
export async function writeFitNote(input: {
  pieces: FitNotePiece[];
  brief: string;
}): Promise<FitNote | null> {
  if (input.pieces.length === 0) return null;
  try {
    const target = await resolveChatTarget();
    const listing = input.pieces
      .map((piece) =>
        [
          `id ${piece.id}`,
          piece.name,
          piece.colour,
          piece.brand,
          piece.category,
          piece.acquisition === "wishlist" ? "wishlist (not owned yet)" : "owned",
          piece.price ? `${piece.currency ?? ""} ${piece.price}`.trim() : null,
        ]
          .filter(Boolean)
          .join(" · "),
      )
      .join("\n");

    const raw = await chatJson(target, [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: `Client: ${input.brief || "no measurements on file"}.\nPieces in this fit:\n${listing}\n\nGive the JSON object only.`,
      },
    ]);

    const parsed = JSON.parse(raw) as { overall?: unknown; pieces?: Record<string, unknown> };
    const line = (value: unknown) =>
      typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : null;

    const pieces: Record<string, string> = {};
    for (const piece of input.pieces) {
      const note = line(parsed.pieces?.[piece.id]);
      if (note) pieces[piece.id] = note;
    }
    const overall = line(parsed.overall);
    if (!overall && Object.keys(pieces).length === 0) return null;
    return { overall, pieces };
  } catch {
    // A missing key or a rate limit must never fail the render itself.
    return null;
  }
}

export function parseFitNote(raw: string | null): FitNote | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as FitNote;
    if (!value || typeof value !== "object") return null;
    return { overall: value.overall ?? null, pieces: value.pieces ?? {} };
  } catch {
    return { overall: raw, pieces: {} };
  }
}
