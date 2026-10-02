import { chatJson, resolveChatTarget } from "./ai-chat.server";

export type StylistOutfit = {
  title: string;
  pieces: string[];
  why: string;
};

export type StylistBuy = {
  item: string;
  colour: string | null;
  why: string;
};

export type StylistComplexion = {
  /** Short written read on skin tone, hair and overall colour contrast. */
  read: string;
  undertone: string | null;
  depth: string | null;
  contrast: string | null;
  flatter: string[];
  avoid: string[];
};

export type StylistAdvice = {
  complexion: StylistComplexion | null;
  palette: string[];
  outfits: StylistOutfit[];
  shopping: StylistBuy[];
  note: string | null;
};

export type SavedStylistAdvice = {
  advice: StylistAdvice;
  createdAt: string;
};

/** Returns the most recent styling write-up saved for this closet. */
export async function loadSavedAdvice(): Promise<SavedStylistAdvice | null> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("stylist_reports")
    .select("payload, created_at")
    .eq("closet_id", closetId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  return { advice: data.payload as unknown as StylistAdvice, createdAt: data.created_at };
}

async function saveAdvice(advice: StylistAdvice): Promise<SavedStylistAdvice> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const { data } = await getAdmin()
    .from("stylist_reports")
    .insert({ closet_id: closetId, payload: advice as unknown as never })
    .select("created_at")
    .single();
  return { advice, createdAt: data?.created_at ?? new Date().toISOString() };
}

const SYSTEM = `You are a personal stylist writing for one client.
Reply with a single JSON object and nothing else.
Shape: {"complexion":{"read":string,"undertone":string|null,"depth":string|null,"contrast":string|null,"flatter":string[],"avoid":string[]}|null,"palette":string[],"outfits":[{"title":string,"pieces":string[],"why":string}],"shopping":[{"item":string,"colour":string|null,"why":string}],"note":string|null}
- complexion: only when a photo of the client is provided. Read their skin tone, undertone (warm/cool/neutral/olive), depth (fair to deep), hair and eye colour, and the contrast between them. "read" is 2-3 warm, specific, respectful sentences written to the client in second person. "flatter" and "avoid" are 3-5 colour names each. Never guess age, weight, ethnicity or health. If no photo is given, return null.
- palette: 4-6 colour names that flatter the client's colouring and existing wardrobe.
- outfits: 3-4 combinations built ONLY from the pieces listed. Use the exact piece names.
- shopping: 3-5 pieces worth buying next, described generically (type, cut, colour). No shop names or links.
- why: one sentence each, referencing proportion, colour or occasion.
- note: one short line of fit advice for the client's measurements, or null.
Keep every line under 160 characters. No markdown.`;

/** Builds outfit and shopping advice from the wardrobe plus the client's profile. */
export async function getStyleAdvice(): Promise<SavedStylistAdvice> {
  const [{ loadWardrobe }, { loadAccount }] = await Promise.all([
    import("./wardrobe.server"),
    import("./account.server"),
  ]);
  const [wardrobe, account] = await Promise.all([loadWardrobe(), loadAccount()]);

  if (wardrobe.garments.length === 0) {
    throw new Error("Add a few pieces to your wardrobe first");
  }

  const profile = account.profile;
  const brief = [
    profile?.heightCm ? `height ${profile.heightCm}cm` : null,
    profile?.weightKg ? `weight ${profile.weightKg}kg` : null,
    profile?.chestCm ? `chest ${profile.chestCm}cm` : null,
    profile?.waistCm ? `waist ${profile.waistCm}cm` : null,
    profile?.hipsCm ? `hips ${profile.hipsCm}cm` : null,
    profile?.preferredSize ? `usual size ${profile.preferredSize}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const pieces = wardrobe.garments
    .slice(0, 60)
    .map((garment) =>
      [garment.name, garment.colour, garment.category, garment.season, garment.occasion]
        .filter(Boolean)
        .join(" · "),
    )
    .join("\n");

  const target = await resolveChatTarget();
  const portraitUrl =
    wardrobe.bodyPhotos.find((photo) => photo.is_primary)?.imageSrc ??
    wardrobe.bodyPhotos[0]?.imageSrc ??
    account.profile?.avatarUrl ??
    null;
  // Gemini won't download remote URLs ("Cannot fetch content"), so send the photo inline.
  // An unreachable photo just means no colouring read, not a failed report.
  const portrait = portraitUrl
    ? await (async () => {
        try {
          const { toDataUrl } = await import("./import-garment.server");
          const response = await fetch(portraitUrl);
          return response.ok ? await toDataUrl(response) : null;
        } catch {
          return null;
        }
      })()
    : null;

  const prompt = `Client: ${brief || "no measurements on file"}.
Wardrobe:
${pieces}

${portrait ? "A photo of the client is attached - read their colouring from it." : "No photo of the client is available, so set complexion to null."}
Give the JSON object only.`;

  const raw = await chatJson(target, [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: portrait
        ? [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: portrait } },
          ]
        : prompt,
    },
  ]);

  const parsed = JSON.parse(raw) as Partial<StylistAdvice>;
  const text = (value: unknown, max = 200) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

  const advice: StylistAdvice = {
    complexion: (() => {
      const value = parsed.complexion;
      const read = text(value?.read, 600);
      if (!value || !read) return null;
      const list = (input: unknown) =>
        Array.isArray(input)
          ? input.map((item) => text(item, 40)).filter((item): item is string => !!item).slice(0, 6)
          : [];
      return {
        read,
        undertone: text(value.undertone, 40),
        depth: text(value.depth, 40),
        contrast: text(value.contrast, 40),
        flatter: list(value.flatter),
        avoid: list(value.avoid),
      };
    })(),
    palette: Array.isArray(parsed.palette)
      ? parsed.palette.map((item) => text(item, 40)).filter((item): item is string => !!item).slice(0, 8)
      : [],
    outfits: Array.isArray(parsed.outfits)
      ? parsed.outfits
          .map((outfit) => ({
            title: text(outfit?.title, 80) ?? "Look",
            pieces: Array.isArray(outfit?.pieces)
              ? outfit.pieces.map((p) => text(p, 80)).filter((p): p is string => !!p)
              : [],
            why: text(outfit?.why) ?? "",
          }))
          .slice(0, 6)
      : [],
    shopping: Array.isArray(parsed.shopping)
      ? parsed.shopping
          .map((buy) => ({
            item: text(buy?.item, 80) ?? "Piece",
            colour: text(buy?.colour, 40),
            why: text(buy?.why) ?? "",
          }))
          .slice(0, 8)
      : [],
    note: text(parsed.note, 300),
  };

  return saveAdvice(advice);
}
