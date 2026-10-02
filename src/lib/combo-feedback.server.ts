import { chatJson, resolveChatTarget } from "./ai-chat.server";

export type ComboFeedback = {
  score: number;
  verdict: string;
  works: string[];
  clashes: string[];
};

const SYSTEM = `You are a sharp personal stylist giving instant feedback while a client builds an outfit.
Reply with a single JSON object and nothing else.
Shape: {"score":number,"verdict":string,"works":string[],"clashes":string[]}
- score: 1-10 for how well these pieces work together as one outfit ON THIS CLIENT - including how the colours suit their colouring when it is given.
- verdict: one sentence, under 100 characters.
- works: up to 2 short lines on what pairs well (colour, formality, season, proportion).
- clashes: up to 2 short lines on what fights, each with a fix. Empty array if nothing clashes.
- Judge from the piece details and client details given. Talk about how clothes work with their colouring and proportions, never criticise the body.
- Second person, no markdown, no emoji.`;

/** Rates a fitting-room combination from its tags alone - text only, so it stays fast and free. */
export async function rateCombo(garmentIds: string[]): Promise<ComboFeedback> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const { data, error } = await getAdmin()
    .from("garments")
    .select("name, brand, colour, category, season, occasion")
    .eq("closet_id", closetId)
    .in("id", garmentIds);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Those pieces aren't in your wardrobe");

  const listing = data
    .map((g) => [g.name, g.colour, g.brand, g.category, g.season, g.occasion].filter(Boolean).join(" · "))
    .join("\n");

  const { clientBrief } = await import("./rate-outfit.server");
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
