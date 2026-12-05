import { chatJson, resolveChatTarget } from "./ai-chat.server";
import { SCORING, STYLIST_CRAFT } from "./stylist-craft";

export type ComboFeedback = {
  score: number;
  verdict: string;
  works: string[];
  clashes: string[];
};

const SYSTEM = `You are an exclusive personal stylist giving instant, expert feedback while a client builds an outfit.
Reply with a single JSON object and nothing else.
Shape: {"score":number,"verdict":string,"works":string[],"clashes":string[]}
- score: 1-10 for these pieces as one outfit ON THIS CLIENT, following the scoring rubric below. Judge from the piece details and client details; without a photo, weigh colour against their colouring, how the cuts suit their build, and how the pieces work together.
- verdict: one decisive sentence, under 100 characters.
- works: up to 2 specific lines on what pairs well and why on them (shade harmony, contrast level, proportion, formality, texture, season).
- clashes: up to 2 specific lines on what fights, each with a precise fix. Empty array if nothing clashes.
- Second person, no markdown, no emoji.

${STYLIST_CRAFT}

${SCORING}`;

/** Rates a fitting-room combination from its tags alone - text only, so it stays fast and free. */
export async function rateCombo(garmentIds: string[]): Promise<ComboFeedback> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const { data, error } = await getAdmin()
    .from("garments")
    .select("name, brand, colour, category, season, occasion, fit_for, is_favourite")
    .eq("closet_id", closetId)
    .in("id", garmentIds);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Those pieces aren't in your wardrobe");

  const [{ clientBrief }, { pieceLine, ruleBreaks }] = await Promise.all([
    import("./rate-outfit.server"),
    import("./style-rules"),
  ]);
  const listing = data.map(pieceLine).join("\n");
  const breaks = ruleBreaks(data);
  // A broken hard rule is a fact, not a judgement: answer without the model.
  if (breaks.length) {
    return { score: 2, verdict: "These pieces don't belong in one outfit.", works: [], clashes: breaks.slice(0, 2) };
  }
  const brief = await clientBrief().catch(() => "");
  const raw = await chatJson(await resolveChatTarget("fast"), [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Client: ${brief || "no details on file"}.\nPieces in this outfit:\n${listing}\n\nGive the JSON object only.`,
    },
  ]);

  const parsed = JSON.parse(raw) as Partial<ComboFeedback>;
  const lines = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string" && !!v.trim()).slice(0, 2)
      : [];
  return {
    score: Math.min(10, Math.max(1, Math.round(Number(parsed.score) || 5))),
    verdict: typeof parsed.verdict === "string" ? parsed.verdict.trim().slice(0, 160) : "",
    works: lines(parsed.works),
    clashes: lines(parsed.clashes),
  };
}

/** Rates a saved Look from its pieces and stores the result on the Look. */
export async function rateLook(outfitId: string): Promise<ComboFeedback & { id: string }> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: outfit } = await admin
    .from("outfits")
    .select("id, outfit_pieces(garment_id)")
    .eq("id", outfitId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!outfit) throw new Error("That look no longer exists");
  const ids = (outfit.outfit_pieces ?? []).map((piece) => piece.garment_id).filter(Boolean);
  if (ids.length < 2) throw new Error("A look needs at least two pieces to rate");

  const rating = await rateCombo(ids);
  await admin.from("outfits").update({ ai_rating: rating as unknown as never }).eq("id", outfit.id);
  return { ...rating, id: outfit.id };
}
