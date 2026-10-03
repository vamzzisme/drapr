import { chatJson, resolveChatTarget } from "./ai-chat.server";
import { SCORING, STYLIST_CRAFT } from "./stylist-craft";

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
  /** 1-10 for how the rendered fit suits the wearer; null when no image was rated. */
  score: number | null;
  overall: string | null;
  pieces: Record<string, string>;
};

const SYSTEM = `You are an exclusive personal stylist writing captions under a virtual try-on of your client.
Reply with a single JSON object and nothing else.
Shape: {"score":number|null,"overall":string,"pieces":{"<piece id>":string}}
- score: when an image of the client wearing the fit is attached, 1-10 for how well it suits THEM, following the scoring rubric below. Otherwise null.
- overall: one sentence on how the whole fit reads on this client - the specific reason behind the score.
- pieces: one line per piece id supplied. For pieces the client already owns, give a specific styling or pairing move for their colouring and build. For wishlist pieces (imported from a shop), say plainly whether it is worth buying for them and why.
- Judge colour, cut and proportion from the image and client details; virtual try-ons can distort fit slightly, so do not penalise rendering artefacts.
- Every line under 160 characters, second person, no markdown, no emoji.

${STYLIST_CRAFT}

${SCORING}`;

/** Writes the short styling lines shown under a rendered fit. Best-effort. */
export async function writeFitNote(input: {
  pieces: FitNotePiece[];
  brief: string;
  /** The rendered try-on as a data URL - lets the stylist score the look as worn. */
  resultImage?: string | null;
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
        content: [
          {
            type: "text",
            text: `Client: ${input.brief || "no details on file"}.\nPieces in this fit:\n${listing}\n\n${input.resultImage ? "The client wearing this fit is attached - score it." : "No image - set score to null."}\nGive the JSON object only.`,
          },
          ...(input.resultImage
            ? [{ type: "image_url", image_url: { url: input.resultImage } }]
            : []),
        ],
      },
    ]);

    const parsed = JSON.parse(raw) as { score?: unknown; overall?: unknown; pieces?: Record<string, unknown> };
    const line = (value: unknown) =>
      typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : null;

    const pieces: Record<string, string> = {};
    for (const piece of input.pieces) {
      const note = line(parsed.pieces?.[piece.id]);
      if (note) pieces[piece.id] = note;
    }
    const overall = line(parsed.overall);
    if (!overall && Object.keys(pieces).length === 0) return null;
    const score = Number(parsed.score);
    return {
      score: input.resultImage && score >= 1 ? Math.min(10, Math.round(score)) : null,
      overall,
      pieces,
    };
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
    return { score: value.score ?? null, overall: value.overall ?? null, pieces: value.pieces ?? {} };
  } catch {
    return { score: null, overall: raw, pieces: {} };
  }
}
