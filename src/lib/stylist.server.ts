import { chatJson, resolveChatTarget } from "./ai-chat.server";
import { STYLIST_CRAFT } from "./stylist-craft";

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
  /** Seasonal colour type, e.g. "Deep Autumn". Optional: older reads predate it. */
  season?: string | null;
  faceShape?: string | null;
  /** Build in neutral stylist terms: slim, lean, athletic, average, broad, soft, fuller. */
  build?: string | null;
  /** Frame shape, e.g. rectangle, inverted triangle, triangle, hourglass, oval. */
  bodyShape?: string | null;
  flatter: string[];
  avoid: string[];
  /** Which photo this was read from (body photo id or avatar URL), so a new photo triggers a re-read. */
  source?: string | null;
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
  const advice = data.payload as unknown as StylistAdvice;
  // Without the opt-in, no read reaches the screen or any prompt (P12).
  if (!(await appearanceReadOn())) advice.complexion = null;
  return { advice, createdAt: data.created_at };
}

async function appearanceReadOn(): Promise<boolean> {
  const { loadSettings } = await import("./wardrobe.server");
  return (await loadSettings().catch(() => null))?.appearanceRead ?? false;
}

/** "Forget my read": clears the colouring, face-shape and build read from this closet's report. */
export async function forgetAppearanceRead(): Promise<void> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: rows } = await admin.from("stylist_reports").select("id, payload").eq("closet_id", closetId);
  await Promise.all(
    (rows ?? [])
      .filter((row) => (row.payload as unknown as StylistAdvice | null)?.complexion)
      .map((row) =>
        admin
          .from("stylist_reports")
          .update({ payload: { ...(row.payload as object), complexion: null } as unknown as never })
          .eq("id", row.id),
      ),
  );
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
    .select("id, created_at")
    .single();
  // One report per closet: the new one replaces the rest.
  if (data) await getAdmin().from("stylist_reports").delete().eq("closet_id", closetId).neq("id", data.id);
  return { advice, createdAt: data?.created_at ?? new Date().toISOString() };
}

/** What a colouring read covers - shared by the full report and the quick re-read. */
const COMPLEXION_FIELDS = `"read" is 3-4 specific, respectful sentences to the client in second person covering skin tone, undertone, hair and eye colour, contrast, face shape and the features that matter for necklines and collars, and their build and frame. undertone: warm, cool, neutral or olive. depth: fair, light, medium, tan or deep. contrast: low, medium or high. season: their seasonal colour type (e.g. "Soft Summer", "Deep Autumn"). faceShape: oval, round, square, heart, oblong or diamond. build: slim, lean, athletic, average, broad, soft or fuller - null if the body is not visible. bodyShape: rectangle, inverted triangle, triangle, hourglass or oval - null if not visible. "flatter" and "avoid" are 4-6 precise shades each, every one written as "shade name #RRGGBB" with the hex of that exact shade (e.g. "rust #B7410E"). Never guess age, ethnicity or health.`;

const SYSTEM = `You are an exclusive personal stylist writing a private style report for one client.
Reply with a single JSON object and nothing else.
Shape: {"complexion":{"read":string,"undertone":string|null,"depth":string|null,"contrast":string|null,"season":string|null,"faceShape":string|null,"build":string|null,"bodyShape":string|null,"flatter":string[],"avoid":string[]}|null,"palette":string[],"outfits":[{"title":string,"pieces":string[],"why":string}],"shopping":[{"item":string,"colour":string|null,"why":string}],"note":string|null}
- complexion: only when a photo of the client is provided, else null. ${COMPLEXION_FIELDS}
- palette: 5-7 precise shades chosen for their colouring and season, not generic colour words, each written as "shade name #RRGGBB" (e.g. "ink navy #1F2A44", "warm ivory #F3EBDD").
- outfits: 3-4 combinations built ONLY from the pieces listed, using the exact piece names. Each must suit their colouring AND their build. A dress covers top and bottom: an outfit with a dress has no separate top or bottoms (outerwear, shoes and accessories are fine).
- shopping: 3-5 pieces worth buying next that fill a real gap for their colouring, build and wardrobe - type, cut, fabric and shade. "colour" is written as "shade name #RRGGBB". No shop names or links.
- why: one sentence each naming the specific colour, proportion or fit reason it works on THIS client.
- note: one or two lines of fit advice specific to their build and measurements (lengths, rise, shoulder, ease), or null.
Keep every line under 180 characters. No markdown.

${STYLIST_CRAFT}`;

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
  const source = await portraitSource();
  const portrait = source ? await inlinePortrait(source.url) : null;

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
    complexion: portrait ? parseComplexion(parsed.complexion, source?.key ?? null) : null,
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

const text = (value: unknown, max = 200) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

/** Validates a model's complexion object; null when there is no usable read. */
function parseComplexion(value: unknown, source: string | null): StylistComplexion | null {
  const input = value as Partial<StylistComplexion> | null | undefined;
  const read = text(input?.read, 600);
  if (!input || !read) return null;
  const list = (items: unknown) =>
    Array.isArray(items)
      ? items.map((item) => text(item, 40)).filter((item): item is string => !!item).slice(0, 6)
      : [];
  return {
    read,
    undertone: text(input.undertone, 40),
    depth: text(input.depth, 40),
    contrast: text(input.contrast, 40),
    season: text(input.season, 40),
    faceShape: text(input.faceShape, 40),
    build: text(input.build, 40),
    bodyShape: text(input.bodyShape, 40),
    flatter: list(input.flatter),
    avoid: list(input.avoid),
    source,
  };
}

/** The photo colouring is read from: default body shot, else the first one, else the avatar. */
async function portraitSource(): Promise<{ key: string; url: string } | null> {
  // Every photo read (full report and the background re-read) starts here.
  if (!(await appearanceReadOn())) return null;
  const [{ requireClosetId }, { getAdmin }, { resolveImage }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
    import("./storage.server"),
  ]);
  const closetId = await requireClosetId();
  const { data: photo } = await getAdmin()
    .from("body_photos")
    .select("id, image_key, image_url")
    .eq("closet_id", closetId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (photo) {
    const url = await resolveImage(photo.image_key, photo.image_url);
    return url ? { key: photo.id, url } : null;
  }
  const { loadAccount } = await import("./account.server");
  const avatar = (await loadAccount().catch(() => null))?.profile?.avatarUrl ?? null;
  return avatar ? { key: avatar, url: avatar } : null;
}

/** Gemini won't download remote URLs ("Cannot fetch content"), so photos go inline. */
async function inlinePortrait(url: string): Promise<string | null> {
  try {
    const { toDataUrl } = await import("./import-garment.server");
    const response = await fetch(url);
    return response.ok ? await toDataUrl(response) : null;
  } catch {
    return null;
  }
}

const COMPLEXION_SYSTEM = `You are an exclusive personal stylist reading a client's colouring, face and frame from a photo.
Reply with a single JSON object and nothing else.
Shape: {"read":string,"undertone":string|null,"depth":string|null,"contrast":string|null,"season":string|null,"faceShape":string|null,"build":string|null,"bodyShape":string|null,"flatter":string[],"avoid":string[]}
- ${COMPLEXION_FIELDS}
- If no face is visible, reply {"read":""}.

${STYLIST_CRAFT}`;

/**
 * Keeps the colouring read in step with the client's photo: when the default
 * body shot (or avatar) differs from the one last read, reads it again and
 * stores it on the latest stylist report. Cheap no-op when nothing changed.
 */
export async function refreshColouring(): Promise<{ updated: boolean }> {
  const [{ requireClosetId }, { getAdmin }] = await Promise.all([
    import("./closet.server"),
    import("./db.server"),
  ]);
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const [source, { data: latest }] = await Promise.all([
    portraitSource(),
    admin
      .from("stylist_reports")
      .select("id, payload")
      .eq("closet_id", closetId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!source) return { updated: false };
  const advice = (latest?.payload ?? null) as unknown as StylistAdvice | null;
  // Reads from before face shape, build and colour hex codes were captured get one fresh read.
  const hasHexes = (advice?.complexion?.flatter ?? []).some((shade) => /#[0-9a-f]{3,6}\b/i.test(shade));
  if (advice?.complexion?.source === source.key && advice.complexion.build !== undefined && hasHexes) {
    return { updated: false };
  }

  const portrait = await inlinePortrait(source.url);
  if (!portrait) return { updated: false };
  const raw = await chatJson(await resolveChatTarget(), [
    { role: "system", content: COMPLEXION_SYSTEM },
    {
      role: "user",
      content: [
        { type: "text", text: "Read my colouring. Give the JSON object only." },
        { type: "image_url", image_url: { url: portrait } },
      ],
    },
  ]);
  const complexion = parseComplexion(JSON.parse(raw), source.key);
  if (!complexion) return { updated: false };

  if (latest && advice) {
    await admin
      .from("stylist_reports")
      .update({ payload: { ...advice, complexion } as unknown as never })
      .eq("id", latest.id);
  } else {
    const fresh: StylistAdvice = { complexion, palette: [], outfits: [], shopping: [], note: null };
    await admin.from("stylist_reports").insert({ closet_id: closetId, payload: fresh as unknown as never });
  }
  return { updated: true };
}
