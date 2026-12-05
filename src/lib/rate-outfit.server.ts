import { chatJson, resolveChatTarget } from "./ai-chat.server";
import { SCORING, STYLIST_CRAFT } from "./stylist-craft";

export type OutfitImprovement = {
  /** What to change, e.g. "Swap the sneakers for brown loafers". */
  suggestion: string;
  why: string;
  /** Exact name of a wardrobe piece that delivers the suggestion, if one fits. */
  wardrobePiece: string | null;
};

export type ColourCheck = {
  /** Do the top, bottom and shoes go with each other, by name and shade. */
  together: string;
  /** Does the top's colour suit the client's face and colouring. */
  nearFace: string;
};

export type OutfitRating = {
  score: number;
  verdict: string;
  /** Optional: ratings saved before the colour check existed don't have it. */
  colours?: ColourCheck | null;
  /** How the colours and cut suit this client's colouring and proportions. */
  suitsYou: string;
  reasoning: string[];
  works: string[];
  improve: OutfitImprovement[];
};

const SYSTEM = `You are an exclusive personal stylist giving a client a candid, expert rating of the outfit they are wearing in a photo.
Reply with a single JSON object and nothing else.
Shape: {"score":number,"verdict":string,"colours":{"together":string,"nearFace":string},"suitsYou":string,"reasoning":string[],"works":string[],"improve":[{"suggestion":string,"why":string,"wardrobePiece":string|null}]}
- score: 1-10 for this outfit ON THIS CLIENT, following the scoring rubric below.
- colours.together: one sentence naming the top, bottom and shoe shades you see and whether they go with each other. If two of them clash, say so plainly and why (undertone, contrast or saturation).
- colours.nearFace: one sentence on whether the top's shade suits their face and colouring, and why.
- If either colour check is a miss, the FIRST improve item keeps the top and swaps the bottom: name 1-2 exact trouser/skirt shades that pair with this top and suit them, preferring a bottom from their wardrobe list.
- suitsYou: 2 sentences on how it works on them specifically - the colours near their face against their colouring, and the cut, lengths and volume against their face shape and build. Use the client details given; read colouring, face and build from the photo when none are given.
- verdict: one decisive sentence, under 120 characters.
- reasoning: 3-4 lines, each naming a specific observation (shade, seam, length, proportion, fabric) and how it moved the score.
- works: 1-3 specific things that already work, and why on them.
- improve: 2-4 concrete changes ordered by impact - exact piece, shade, cut, length or tuck/roll/size fix. Prefer a piece from the client's wardrobe list when one fits: set wardrobePiece to its EXACT name from the list. Otherwise describe a generic piece (type, cut, fabric, shade) and set wardrobePiece to null.
- If no person or outfit is visible, give score 0, say so in the verdict, and leave the lists empty.
- Second person, every line under 180 characters, no markdown, no emoji.

${STYLIST_CRAFT}

${SCORING}`;

/**
 * Who the client is, for any rating: measurements plus the colouring read from
 * their latest stylist report. Empty parts are skipped.
 */
export async function clientBrief(): Promise<string> {
  const [{ loadAccount }, { loadSavedAdvice }] = await Promise.all([
    import("./account.server"),
    import("./stylist.server"),
  ]);
  const [account, saved] = await Promise.all([
    loadAccount().catch(() => null),
    loadSavedAdvice().catch(() => null),
  ]);
  const p = account?.profile;
  const c = saved?.advice.complexion;
  return [
    p?.dressesAs && p.dressesAs !== "any" ? `dresses in ${p.dressesAs === "men" ? "menswear" : "womenswear"}` : null,
    p?.heightCm ? `height ${p.heightCm}cm` : null,
    p?.weightKg ? `weight ${p.weightKg}kg` : null,
    p?.chestCm ? `chest ${p.chestCm}cm` : null,
    p?.waistCm ? `waist ${p.waistCm}cm` : null,
    p?.hipsCm ? `hips ${p.hipsCm}cm` : null,
    p?.preferredSize ? `usual size ${p.preferredSize}` : null,
    c?.undertone ? `${c.undertone} undertone` : null,
    c?.depth ? `${c.depth} skin depth` : null,
    c?.contrast ? `${c.contrast} contrast` : null,
    c?.season ? `${c.season} colouring` : null,
    c?.faceShape ? `${c.faceShape} face` : null,
    c?.build ? `${c.build} build` : null,
    c?.bodyShape ? `${c.bodyShape} frame` : null,
    c?.flatter.length ? `colours that flatter: ${c.flatter.join(", ")}` : null,
    c?.avoid.length ? `colours to avoid: ${c.avoid.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * What this client has shown they like and dislike: favourite pieces, saved
 * try-ons and rated Looks. One line each, empty when there is nothing yet.
 */
export async function tasteBrief(): Promise<string> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const [{ data: garments }, { data: saved }, { data: looks }] = await Promise.all([
    admin.from("garments").select("id, name, is_favourite").eq("closet_id", closetId),
    admin
      .from("tryon_jobs")
      .select("garment_ids, garment_id")
      .eq("closet_id", closetId)
      .eq("is_saved", true)
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("outfits")
      .select("name, ai_rating, outfit_pieces(garment_id)")
      .eq("closet_id", closetId)
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  const names = new Map((garments ?? []).map((g) => [g.id, g.name]));
  const combo = (ids: (string | null)[]) => ids.map((id) => (id ? names.get(id) : null)).filter(Boolean).join(" + ");
  const favourites = (garments ?? []).filter((g) => g.is_favourite).map((g) => g.name).slice(0, 12);
  const savedFits = (saved ?? [])
    .map((job) => combo(job.garment_ids?.length ? job.garment_ids : [job.garment_id]))
    .filter(Boolean);
  const rated = (looks ?? [])
    .map((look) => {
      const score = (look.ai_rating as { score?: number } | null)?.score;
      const pieces = combo((look.outfit_pieces ?? []).map((piece) => piece.garment_id));
      return score && pieces ? { score, line: `${pieces} ${score}/10` } : null;
    })
    .filter((look): look is { score: number; line: string } => !!look);
  return [
    favourites.length ? `Favourite pieces: ${favourites.join(", ")}.` : null,
    savedFits.length ? `Try-ons they saved: ${savedFits.join("; ")}.` : null,
    rated.some((l) => l.score >= 7) ? `Looks rated high: ${rated.filter((l) => l.score >= 7).map((l) => l.line).join("; ")}.` : null,
    rated.some((l) => l.score <= 4) ? `Looks rated low: ${rated.filter((l) => l.score <= 4).map((l) => l.line).join("; ")}.` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export type SavedOutfitRating = OutfitRating & {
  id: string | null;
  createdAt: string;
  note: string | null;
  imageSrc: string | null;
  /** Storage key of the rated photo, so the chat can show it without a second upload. */
  imageKey: string | null;
};

/** Scores the outfit in a photo and suggests changes, preferring pieces already owned. */
export async function rateOutfit(imageDataUrl: string, note: string): Promise<SavedOutfitRating> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo of your outfit first");

  const { loadWardrobe } = await import("./wardrobe.server");
  const { pieceLine } = await import("./style-rules");
  const [wardrobe, brief, taste] = await Promise.all([loadWardrobe(), clientBrief(), tasteBrief().catch(() => "")]);
  const pieces = wardrobe.garments.slice(0, 80).map(pieceLine).join("\n");

  const prompt = `Client: ${brief || "no details on file - read colouring from the photo"}
${taste ? `${taste}\n` : ""}${note.trim() ? `Client's note: ${note.trim()}\n` : ""}Client's wardrobe:
${pieces || "(empty - suggest generic pieces only)"}

Rate the outfit in the photo. Give the JSON object only.`;

  const raw = await chatJson(await resolveChatTarget("smart"), [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ]);

  const parsed = JSON.parse(raw) as Partial<OutfitRating>;
  const text = (value: unknown, max = 200) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
  const lines = (value: unknown, limit: number) =>
    Array.isArray(value)
      ? value.map((item) => text(item)).filter((item): item is string => !!item).slice(0, limit)
      : [];

  const together = text(parsed.colours?.together, 240);
  const nearFace = text(parsed.colours?.nearFace, 240);
  const rating: OutfitRating = {
    score: Math.min(10, Math.max(0, Math.round(Number(parsed.score) || 0))),
    verdict: text(parsed.verdict) ?? "",
    colours: together || nearFace ? { together: together ?? "", nearFace: nearFace ?? "" } : null,
    suitsYou: text(parsed.suitsYou, 320) ?? "",
    reasoning: lines(parsed.reasoning, 4),
    works: lines(parsed.works, 3),
    improve: Array.isArray(parsed.improve)
      ? parsed.improve
          .map((item) => ({
            suggestion: text(item?.suggestion) ?? "",
            why: text(item?.why) ?? "",
            wardrobePiece: text(item?.wardrobePiece, 120),
          }))
          .filter((item) => item.suggestion)
          .slice(0, 4)
      : [],
  };
  return saveRating(rating, imageDataUrl, note.trim() || null);
}

/** Files the rating with its photo. Best-effort: a storage hiccup never loses the answer. */
async function saveRating(
  rating: OutfitRating,
  imageDataUrl: string,
  note: string | null,
): Promise<SavedOutfitRating> {
  const unsaved = {
    ...rating,
    id: null,
    createdAt: new Date().toISOString(),
    note,
    imageSrc: imageDataUrl,
    imageKey: null,
  };
  try {
    const [{ requireClosetId }, { getAdmin }, { storeImage }, { resolveImage }] = await Promise.all([
      import("./closet.server"),
      import("./db.server"),
      import("./wardrobe.server"),
      import("./storage.server"),
    ]);
    const closetId = await requireClosetId();
    const imageKey = await storeImage("ratings", imageDataUrl);
    const { data, error } = await getAdmin()
      .from("outfit_ratings")
      .insert({ closet_id: closetId, image_key: imageKey, note, score: rating.score, payload: rating as unknown as never })
      .select("id, created_at")
      .single();
    if (error || !data) return unsaved;
    return {
      ...unsaved,
      id: data.id,
      createdAt: data.created_at,
      imageSrc: await resolveImage(imageKey, null),
      imageKey,
    };
  } catch {
    return unsaved;
  }
}
