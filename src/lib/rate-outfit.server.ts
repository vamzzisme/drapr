import { chatJson, resolveChatTarget } from "./ai-chat.server";

export type OutfitImprovement = {
  /** What to change, e.g. "Swap the sneakers for brown loafers". */
  suggestion: string;
  why: string;
  /** Exact name of a wardrobe piece that delivers the suggestion, if one fits. */
  wardrobePiece: string | null;
};

export type OutfitRating = {
  score: number;
  verdict: string;
  /** How the colours and cut suit this client's colouring and proportions. */
  suitsYou: string;
  reasoning: string[];
  works: string[];
  improve: OutfitImprovement[];
};

const SYSTEM = `You are an honest, encouraging personal stylist rating the outfit a client is wearing in a photo.
Reply with a single JSON object and nothing else.
Shape: {"score":number,"verdict":string,"suitsYou":string,"reasoning":string[],"works":string[],"improve":[{"suggestion":string,"why":string,"wardrobePiece":string|null}]}
- score: 1-10 for the outfit ON THIS CLIENT - how well the colours suit their colouring (skin tone, undertone, hair), how the cut and proportions work with their frame, fit, cohesion, and the occasion if they give one.
- suitsYou: 1-2 sentences on how this outfit suits the client specifically - colours near their face against their colouring, and how the cut works with their proportions. Use the client details given; read colouring from the photo when none are given.
- verdict: one sentence, under 120 characters.
- reasoning: 2-4 short lines explaining the score.
- works: 1-3 things that already work.
- improve: 2-4 concrete changes. Prefer a piece from the client's wardrobe list when one fits: set wardrobePiece to its EXACT name from the list. Otherwise describe a generic piece (type, cut, colour) and set wardrobePiece to null.
- Talk about how clothes work WITH the client's colouring and proportions, never about the body itself. Never criticise weight, shape, age, ethnicity or attractiveness.
- If no person or outfit is visible, give score 0, say so in the verdict, and leave the lists empty.
- Second person, every line under 160 characters, no markdown, no emoji.`;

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
    p?.heightCm ? `height ${p.heightCm}cm` : null,
    p?.weightKg ? `weight ${p.weightKg}kg` : null,
    p?.chestCm ? `chest ${p.chestCm}cm` : null,
    p?.waistCm ? `waist ${p.waistCm}cm` : null,
    p?.hipsCm ? `hips ${p.hipsCm}cm` : null,
    p?.preferredSize ? `usual size ${p.preferredSize}` : null,
    c?.undertone ? `${c.undertone} undertone` : null,
    c?.depth ? `${c.depth} skin depth` : null,
    c?.contrast ? `${c.contrast} contrast` : null,
    c?.flatter.length ? `colours that flatter: ${c.flatter.join(", ")}` : null,
    c?.avoid.length ? `colours to avoid: ${c.avoid.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("; ");
}

export type SavedOutfitRating = OutfitRating & {
  id: string | null;
  createdAt: string;
  note: string | null;
  imageSrc: string | null;
};

/** Scores the outfit in a photo and suggests changes, preferring pieces already owned. */
export async function rateOutfit(imageDataUrl: string, note: string): Promise<SavedOutfitRating> {
  if (!imageDataUrl.startsWith("data:image/")) throw new Error("Add a photo of your outfit first");

  const { loadWardrobe } = await import("./wardrobe.server");
  const [wardrobe, brief] = await Promise.all([loadWardrobe(), clientBrief()]);
  const pieces = wardrobe.garments
    .slice(0, 80)
    .map((g) => [g.name, g.colour, g.category].filter(Boolean).join(" · "))
    .join("\n");

  const prompt = `Client: ${brief || "no details on file - read colouring from the photo"}
${note.trim() ? `Client's note: ${note.trim()}\n` : ""}Client's wardrobe:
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

  const rating: OutfitRating = {
    score: Math.min(10, Math.max(0, Math.round(Number(parsed.score) || 0))),
    verdict: text(parsed.verdict) ?? "",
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
  const unsaved = { ...rating, id: null, createdAt: new Date().toISOString(), note, imageSrc: imageDataUrl };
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
    return { ...unsaved, id: data.id, createdAt: data.created_at, imageSrc: await resolveImage(imageKey, null) };
  } catch {
    return unsaved;
  }
}

/** The closet's recent ratings, newest first. */
export async function listOutfitRatings(): Promise<SavedOutfitRating[]> {
  const [{ requireClosetId }, { getAdmin }, { resolveImage }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
    import("./storage.server"),
  ]);
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("outfit_ratings")
    .select("id, image_key, note, payload, created_at")
    .eq("closet_id", closetId)
    .order("created_at", { ascending: false })
    .limit(12);
  return Promise.all(
    (data ?? []).map(async (row) => ({
      ...(row.payload as unknown as OutfitRating),
      id: row.id,
      createdAt: row.created_at,
      note: row.note,
      imageSrc: await resolveImage(row.image_key, null),
    })),
  );
}

export async function deleteOutfitRating(id: string): Promise<{ id: string }> {
  const [{ requireClosetId }, { getAdmin }, { removeObject }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
    import("./storage.server"),
  ]);
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("outfit_ratings")
    .delete()
    .eq("id", id)
    .eq("closet_id", closetId)
    .select("image_key")
    .maybeSingle();
  if (data?.image_key) await removeObject(data.image_key).catch(() => undefined);
  return { id };
}
