import type {
  FitProfile,
  TryOnEngine,
  TryOnInput,
  TryOnOutput,
  TryOnPiece,
  TryOnProvider,
} from "./types";

/* ------------------------------------------------------------------ */
/* Shared prompt: multi-piece drape, sized against real measurements.  */
/* ------------------------------------------------------------------ */

/** Falls back to the single-garment fields when no piece list was given. */
export function pieceList(input: TryOnInput): TryOnPiece[] {
  if (input.pieces?.length) return input.pieces;
  return [
    {
      id: "",
      url: input.garmentUrl,
      description: input.garmentDescription || "clothing item",
      slot: "top",
    },
  ];
}

const SLOT_WORDS: Record<TryOnPiece["slot"], string> = {
  top: "upper body (replace the existing top layer)",
  bottom: "lower body (replace the existing trousers, skirt or shorts)",
  full: "whole body as a single full-length garment",
  outer: "over the top layer as an outer layer (jacket or coat), keeping the top visible where it would show",
  accessory: "as an accessory, placed where that kind of item is normally worn",
};

/** Turns saved measurements into fit guidance the image model can act on. */
function fitBrief(fit?: FitProfile | null): string {
  if (!fit) return "";
  const rows = [
    fit.heightCm ? `height ${fit.heightCm}cm` : null,
    fit.weightKg ? `weight ${fit.weightKg}kg` : null,
    fit.chestCm ? `chest/bust ${fit.chestCm}cm` : null,
    fit.waistCm ? `waist ${fit.waistCm}cm` : null,
    fit.hipsCm ? `hips ${fit.hipsCm}cm` : null,
    fit.preferredSize ? `usual clothing size ${fit.preferredSize}` : null,
    fit.shoeSize ? `shoe size ${fit.shoeSize}` : null,
  ].filter(Boolean);
  if (rows.length === 0) return "";
  return `
The person's real measurements are: ${rows.join(", ")}.
Size every garment to those measurements exactly. Hemlines, waistbands, sleeve length, shoulder seams, bust darts and the break of trousers must land where they would on a body of these proportions - never on a generic or slimmed-down figure.
Do not reshape, slim, lengthen or otherwise alter the person's body to suit the clothes; alter the clothes to suit the body.`;
}

/** Builds one prompt covering every selected piece plus fit guidance. */
export function buildTryOnPrompt(input: TryOnInput): string {
  const pieces = pieceList(input);
  const manifest = pieces
    .map(
      (piece, index) =>
        `Image ${index + 2}: ${piece.description || "clothing item"} - wear it on the ${SLOT_WORDS[piece.slot]}.`,
    )
    .join("\n");

  return `Virtual try-on. Image 1 is a photo of a person. The images after it are separate garments to put on that same person.
${manifest}
Generate a single photorealistic image of the SAME person from image 1 now wearing ALL of the pieces above together as one complete outfit.
Keep the person's face, hair, skin tone, body shape, pose, camera angle, lighting and background exactly as in image 1.
Every piece must be genuinely worn: drape it with realistic folds, wrinkles, shadows, seams and contact with the body, replacing whatever occupied that layer before.
Match each piece's exact colour, pattern, print, texture, collar, buttons, hardware and cut.${fitBrief(input.fit)}
Do NOT paste, overlay or collage the flat garment images on top of the photo. No text, labels, borders or watermarks. Output only the final image.`;
}

const MAX_FETCH_BYTES = 12 * 1024 * 1024;

async function fetchAsDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read source image (${res.status})`);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_FETCH_BYTES) throw new Error("Source image is too large");
  const contentType = res.headers.get("content-type") ?? "image/jpeg";
  return `data:${contentType};base64,${toBase64(new Uint8Array(buffer))}`;
}

async function fetchAsBlob(url: string): Promise<Blob> {
  if (url.startsWith("data:")) {
    const [header, payload] = url.split(",", 2);
    const contentType = header?.slice(5).split(";")[0] || "image/jpeg";
    return new Blob([fromBase64(payload ?? "") as unknown as BlobPart], { type: contentType });
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read source image (${res.status})`);
  return res.blob();
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* ------------------------------------------------------------------ */
/* Mock - retired. It returned a flat "PREVIEW COMPOSITE" overlay, not */
/* a drape. Kept only so old jobs tagged "mock" still have a label.    */
/* ------------------------------------------------------------------ */

const mockProvider: TryOnProvider = {
  id: "mock",
  label: "Studio Mock",
  isAvailable: () => false,
  run: async () => {
    throw new Error("Studio Mock is retired");
  },
};

/* ------------------------------------------------------------------ */
/* Lovable AI - generative try-on, drapes the garment on the person.   */
/* ------------------------------------------------------------------ */

const LOVABLE_MODEL = "google/gemini-3.1-flash-image";

function findImageUrl(node: unknown, depth = 0): string | null {
  if (depth > 8 || node == null) return null;
  if (typeof node === "string") {
    return node.startsWith("data:image") || /^https?:\/\/\S+$/.test(node) ? node : null;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findImageUrl(child, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    const b64 = record["b64_json"];
    if (typeof b64 === "string") return `data:image/png;base64,${b64}`;
    for (const key of ["url", "image_url", "images", "data", "message", "choices", "content"]) {
      if (key in record) {
        const found = findImageUrl(record[key], depth + 1);
        if (found) return found;
      }
    }
    for (const value of Object.values(record)) {
      const found = findImageUrl(value, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

async function toBytes(source: string): Promise<TryOnOutput> {
  if (source.startsWith("data:")) {
    const [header, payload] = source.split(",", 2);
    const contentType = header?.slice(5).split(";")[0] || "image/png";
    return { bytes: fromBase64(payload ?? ""), contentType };
  }
  const res = await fetch(source);
  if (!res.ok) throw new Error("Could not download the try-on result");
  return {
    bytes: new Uint8Array(await res.arrayBuffer()),
    contentType: res.headers.get("content-type") ?? "image/png",
  };
}

const lovableProvider: TryOnProvider = {
  id: "lovable_ai",
  label: "Lovable AI",
  isAvailable: () => Boolean(process.env["LOVABLE_API_KEY"]),
  run: async (input) => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Lovable AI is not configured");

    const pieces = pieceList(input);
    const [person, ...garments] = await Promise.all([
      fetchAsDataUrl(input.personUrl),
      ...pieces.map((piece) => fetchAsDataUrl(piece.url)),
    ]);

    const prompt = buildTryOnPrompt(input);

    const res = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: LOVABLE_MODEL,
        modalities: ["image", "text"],
        stream: false,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: person! } },
              ...garments.map((url) => ({
                type: "image_url" as const,
                image_url: { url },
              })),
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      if (res.status === 429)
        throw new Error("Try-on is busy right now. Try again shortly.");
      if (res.status === 402) throw new Error("AI credits are exhausted for this workspace");
      throw new Error(`Lovable AI rejected the try-on (${res.status})`);
    }

    const json: unknown = await res.json();
    const image = findImageUrl(json);
    if (!image) throw new Error("Lovable AI returned no image");
    return toBytes(image);
  },
};

/* ------------------------------------------------------------------ */
/* Hugging Face Spaces - genuinely free, no key, queued.               */
/* Several public try-on Spaces are tried in order, so one sleeping    */
/* or rate-limited Space does not kill the request.                    */
/* ------------------------------------------------------------------ */

type GradioFile = { path: string; meta: { _type: "gradio.FileData" } };

type SpaceConfig = {
  /** Space id, only used for logs. */
  id: string;
  host: string;
  /** Gradio >= 4.29 serves the API under /gradio_api, older builds at root. */
  prefix: "" | "/gradio_api";
  endpoint: string;
  build: (person: GradioFile, garment: GradioFile, input: TryOnInput) => unknown[];
  /**
   * "call" is the stateless REST route. "queue" joins with a session hash, which
   * some spaces require because their handler reads request.session_hash and
   * rejects the call outright when it is missing.
   */
  protocol?: "call" | "queue";
  /** Queue protocol only: which dependency to fire, from the space's /config. */
  fnIndex?: number;
  triggerId?: number;
  /** Garment kinds this space can drape. */
  drapes: Array<"upper" | "lower" | "overall">;
  /**
   * Re-dresses the whole body from the garment photo instead of repainting one
   * masked region - so a trousers photo of a model in another shirt brings that
   * shirt along. Safe only when nothing has been draped yet.
   */
  wholeOutfit?: boolean;
};

/**
 * The spaces that can drape this garment without undoing earlier layers:
 * whole-outfit spaces only for the first layer, and only for tops and dresses
 * (a trousers photo usually shows a top too); every later layer goes to a
 * space that repaints just its own region.
 */
export function spacesFor<T extends Pick<SpaceConfig, "drapes" | "wholeOutfit">>(
  spaces: T[],
  category: "upper" | "lower" | "overall",
  layered: boolean,
): T[] {
  return spaces.filter(
    (space) =>
      space.drapes.includes(category) && !(space.wholeOutfit && (layered || category === "lower")),
  );
}

function hfCategory(input: TryOnInput): "upper" | "lower" | "overall" {
  const slot = pieceList(input)[0]?.slot ?? "top";
  if (slot === "bottom") return "lower";
  if (slot === "full") return "overall";
  return "upper";
}

/** OOTDiffusion's process_hd endpoint only handles upper-body garments. */
const OOTD_CATEGORY: Record<"upper" | "lower" | "overall", number> = {
  upper: 0,
  lower: 1,
  overall: 2,
};

const HF_SPACES: SpaceConfig[] = [
  {
    // Proxies WeShopAI's own backend, which holds face, skin and lighting far
    // better than the open VTON checkpoints below. Its two image inputs are
    // labelled "Main Image"/"Background reference image", but the space's own
    // examples wire the garment into the first and the person into the second.
    id: "WeShopAI/WeShopAI-Virtual-Try-On",
    host: "weshopai-weshopai-virtual-try-on.hf.space",
    prefix: "/gradio_api",
    endpoint: "generate_image",
    protocol: "queue",
    fnIndex: 2,
    triggerId: 15,
    // Third argument is the space's `did` state, which it fills in itself.
    build: (person, garment) => [garment, person, null],
    // No garment-type input: it dresses the person in whatever the photo shows.
    drapes: ["upper", "overall"],
    wholeOutfit: true,
  },
  {
    id: "yisol/IDM-VTON",
    host: "yisol-idm-vton.hf.space",
    // The public space auto-masks the upper body only.
    drapes: ["upper"],
    prefix: "",
    endpoint: "tryon",
    build: (person, garment, input) => [
      { background: person, layers: [], composite: null },
      garment,
      pieceList(input)[0]?.description || input.garmentDescription || "clothing item",
      true,
      false,
      30,
      42,
    ],
  },
  {
    id: "zhengchong/CatVTON",
    host: "zhengchong-catvton.hf.space",
    drapes: ["upper", "lower", "overall"],
    prefix: "/gradio_api",
    endpoint: "submit_function",
    build: (person, garment, input) => [
      { background: person, layers: [], composite: null },
      garment,
      hfCategory(input),
      50,
      2.5,
      42,
      "result only",
    ],
  },
  {
    id: "levihsu/OOTDiffusion",
    host: "levihsu-ootdiffusion.hf.space",
    drapes: ["upper", "lower", "overall"],
    prefix: "/gradio_api",
    endpoint: "process_dc",
    build: (person, garment, input) => [
      person,
      garment,
      OOTD_CATEGORY[hfCategory(input)],
      1,
      20,
      2,
      -1,
    ],
  },
];

/** An override still wins, so a self-hosted Space can be pointed at later. */
export function configuredSpaces(): SpaceConfig[] {
  const override = process.env["HF_SPACE_ID"];
  if (!override) return HF_SPACES;
  const known = HF_SPACES.find((space) => space.id.toLowerCase() === override.toLowerCase());
  const custom: SpaceConfig = known ?? {
    id: override,
    host: `${override.replace(/[/_.]/g, "-").toLowerCase()}.hf.space`,
    prefix: (process.env["HF_SPACE_PREFIX"] as "" | "/gradio_api") ?? "/gradio_api",
    endpoint: process.env["HF_SPACE_ENDPOINT"] ?? "tryon",
    // IDM-VTON's argument shape is the closest thing to a convention among
    // try-on spaces, so an unknown override is best served by it.
    build: HF_SPACES.find((space) => space.id === "yisol/IDM-VTON")!.build,
    drapes: ["upper"],
  };
  return [custom, ...HF_SPACES.filter((space) => space.id !== custom.id)];
}

function hfHeaders(): Record<string, string> {
  const token = process.env["HF_TOKEN"];
  return token ? { authorization: `Bearer ${token}` } : {};
}

async function hfUpload(space: SpaceConfig, blob: Blob, filename: string): Promise<GradioFile> {
  const form = new FormData();
  form.append("files", blob, filename);
  const res = await fetch(`https://${space.host}${space.prefix}/upload`, {
    method: "POST",
    headers: hfHeaders(),
    body: form,
  });
  if (!res.ok) throw new Error(`Space upload rejected (${res.status})`);
  const paths = (await res.json()) as string[];
  if (!paths?.[0]) throw new Error("Space upload returned no file path");
  return { path: paths[0], meta: { _type: "gradio.FileData" } };
}

async function hfReadEvent(space: SpaceConfig, eventId: string): Promise<unknown[]> {
  const res = await fetch(
    `https://${space.host}${space.prefix}/call/${space.endpoint}/${eventId}`,
    { headers: hfHeaders() },
  );
  if (!res.ok || !res.body) throw new Error(`Space did not return a result (${res.status})`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
        continue;
      }
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (event === "error") {
        let detail = "";
        try {
          const parsed = JSON.parse(raw) as unknown;
          detail = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
        } catch {
          detail = raw;
        }
        detail = (detail || "").replace(/^"|"$/g, "").slice(0, 220);
        if (/gpu|quota|zerogpu/i.test(detail)) {
          throw new Error(
            "Free GPU quota is used up on this space. Add an HF_TOKEN (free Hugging Face account) for a bigger quota, or retry later.",
          );
        }
        throw new Error(
          detail ? `Space error: ${detail}` : "The free try-on space returned an error",
        );
      }
      if (event !== "complete") continue;
      return JSON.parse(raw) as unknown[];
    }
  }
  throw new Error("The free try-on space closed before finishing");
}

/**
 * Drives the session-based queue protocol: join with a session hash, then read
 * that session's SSE stream until the job completes.
 */
async function hfRunQueue(space: SpaceConfig, data: unknown[]): Promise<unknown[]> {
  const sessionHash = crypto.randomUUID().replace(/-/g, "").slice(0, 11);

  const join = await fetch(`https://${space.host}${space.prefix}/queue/join`, {
    method: "POST",
    headers: { "content-type": "application/json", ...hfHeaders() },
    body: JSON.stringify({
      data,
      event_data: null,
      fn_index: space.fnIndex,
      trigger_id: space.triggerId,
      session_hash: sessionHash,
    }),
  });
  if (!join.ok) throw new Error(`The free try-on space is busy (${join.status})`);

  const res = await fetch(
    `https://${space.host}${space.prefix}/queue/data?session_hash=${sessionHash}`,
    { headers: hfHeaders() },
  );
  if (!res.ok || !res.body) throw new Error(`Space did not return a result (${res.status})`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // The space reports refusals ("no model in this image") as a warning log and
  // then completes with a null image, so the last warning is the real reason.
  let warning = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "null") continue;

      const event = JSON.parse(raw) as {
        msg?: string;
        log?: string;
        level?: string;
        output?: { data?: unknown[] };
      };

      if (event.msg === "log" && event.level === "warning" && event.log) {
        warning = event.log;
        continue;
      }
      if (event.msg === "unexpected_error") throw new Error("The free try-on space errored");
      if (event.msg !== "process_completed") continue;

      const output = event.output?.data ?? [];
      if (output.every((item) => item == null)) {
        throw new Error(warning || "The free try-on space returned no image");
      }
      return output;
    }
  }
  throw new Error(warning || "The free try-on space closed before finishing");
}

function extractUrl(result: unknown, space: SpaceConfig): string {
  const stack: unknown[] = [result];
  while (stack.length) {
    const node = stack.shift();
    if (typeof node === "string" && /^https?:\/\//.test(node)) return node;
    if (Array.isArray(node)) stack.push(...node);
    else if (node && typeof node === "object") {
      const record = node as Record<string, unknown>;
      if (typeof record["url"] === "string") return record["url"] as string;
      if (typeof record["path"] === "string") {
        return `https://${space.host}${space.prefix}/file=${record["path"] as string}`;
      }
      stack.push(...Object.values(record));
    }
  }
  throw new Error("The free try-on space returned no image");
}

async function runSpace(
  space: SpaceConfig,
  input: TryOnInput,
  personBlob: Blob,
  garmentBlob: Blob,
): Promise<TryOnOutput> {
  const [person, garment] = await Promise.all([
    hfUpload(space, personBlob, "person.jpg"),
    hfUpload(space, garmentBlob, "garment.jpg"),
  ]);

  const data = space.build(person, garment, input);

  let result: unknown[];
  if (space.protocol === "queue") {
    result = await hfRunQueue(space, data);
  } else {
    const submit = await fetch(`https://${space.host}${space.prefix}/call/${space.endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...hfHeaders() },
      body: JSON.stringify({ data }),
    });
    if (!submit.ok) throw new Error(`The free try-on space is busy (${submit.status})`);
    const { event_id: eventId } = (await submit.json()) as { event_id?: string };
    if (!eventId) throw new Error("The free try-on space did not queue the job");
    result = await hfReadEvent(space, eventId);
  }

  const url = extractUrl(result, space);
  const image = await fetch(url, { headers: hfHeaders() });
  if (!image.ok) throw new Error("Could not download the try-on result");
  const buffer = await image.arrayBuffer();
  return {
    bytes: new Uint8Array(buffer),
    contentType: image.headers.get("content-type") ?? "image/png",
    detail: space.id,
  };
}

/**
 * Splits an outfit for the free engine: the try-on spaces drape garments
 * (top, bottom, full-length), one per call; outer layers and accessories they
 * can't place are left for the in-browser edit pass (src/lib/edit-pass.ts).
 */
export function splitPasses(pieces: TryOnPiece[]): { garments: TryOnPiece[]; edits: TryOnPiece[] } {
  const garments = pieces.filter((piece) => piece.slot === "top" || piece.slot === "bottom" || piece.slot === "full");
  const edits = pieces.filter((piece) => piece.slot === "outer" || piece.slot === "accessory");
  return { garments, edits };
}

const hfProvider: TryOnProvider = {
  id: "hf_spaces",
  label: "Free engine (Hugging Face)",
  isAvailable: () => true,
  run: async (input) => {
    const spaces = configuredSpaces();
    // These spaces drape exactly one garment per call, so an outfit is layered
    // by feeding each result back in as the person for the next piece.
    const { garments, edits } = splitPasses(pieceList(input));
    // Never hide what was left out: the job records it and the app says so.
    const skipped = edits.map((piece) => piece.id);

    const failures: string[] = [];
    let personBlob = await fetchAsBlob(input.personUrl);
    let last: TryOnOutput | null = null;

    for (const piece of garments) {
      const scoped: TryOnInput = {
        ...input,
        pieces: [piece],
        garmentUrl: piece.url,
        garmentDescription: piece.description,
      };
      const garmentBlob = await fetchAsBlob(piece.url);

      let draped: TryOnOutput | null = null;
      // Earlier layers must survive this one, so only region-masked spaces once one is on.
      for (const space of spacesFor(spaces, hfCategory(scoped), last !== null)) {
        try {
          draped = await runSpace(space, scoped, personBlob, garmentBlob);
          break;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failures.push(`${space.id}: ${message}`);
          console.error(`[tryon] hf space ${space.id} failed`, error);
        }
      }

      if (!draped) {
        // Keep whatever layers already worked, but say which piece is missing.
        if (last) {
          skipped.push(piece.id);
          continue;
        }
        throw new Error(`Every free try-on space failed - ${failures.join(" · ")}`);
      }

      last = draped;
      personBlob = new Blob([draped.bytes as BlobPart], { type: draped.contentType });
    }

    // Accessories / outer layer only: the photo itself is the base the edit pass works on.
    if (!last) {
      return {
        bytes: new Uint8Array(await personBlob.arrayBuffer()),
        contentType: personBlob.type || "image/jpeg",
        detail: "photo only - pieces added in the browser",
        skipped,
      };
    }
    return { ...last, skipped };
  },
};

/* ------------------------------------------------------------------ */
/* Gemini, using the visitor's own Google AI Studio key.               */
/* Same image model Lovable AI uses, on Google's free tier.            */
/* ------------------------------------------------------------------ */

// Google retires pinned model ids for new keys; try current ones in order.
const GEMINI_IMAGE_MODELS = [
  "gemini-3.1-flash-image",
  "gemini-3-pro-image",
  "gemini-2.5-flash-image",
];

function splitDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const [header, payload] = dataUrl.split(",", 2);
  return {
    mimeType: header?.slice(5).split(";")[0] || "image/jpeg",
    data: payload ?? "",
  };
}

async function runGemini(key: string, input: TryOnInput): Promise<TryOnOutput> {
  const pieces = pieceList(input);
  const [person, ...garments] = await Promise.all([
    fetchAsDataUrl(input.personUrl),
    ...pieces.map((piece) => fetchAsDataUrl(piece.url)),
  ]);

  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [
          { text: buildTryOnPrompt(input) },
          { inlineData: splitDataUrl(person!) },
          ...garments.map((url) => ({ inlineData: splitDataUrl(url) })),
        ],
      },
    ],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
  });

  let res: Response | null = null;
  let lastError = "";
  let usedModel = "";
  for (const model of GEMINI_IMAGE_MODELS) {
    const attempt = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body,
      },
    );
    if (attempt.ok) {
      res = attempt;
      usedModel = model;
      break;
    }
    const detail = (await attempt.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    lastError = detail?.error?.message ?? `Gemini rejected the try-on (${attempt.status})`;
    // Image generation has no free-tier quota at all, so a 429 reading "limit: 0"
    // means billing is off on that project - no other model id will fare better.
    if (attempt.status === 429 && /limit:\s*0/.test(lastError)) {
      throw new Error(
        "Gemini image generation needs billing enabled on the Google Cloud project; the free tier allows no image requests.",
      );
    }
    // Only a missing/retired model is worth retrying with another id.
    if (attempt.status !== 404 && attempt.status !== 400) break;
  }

  if (!res) throw new Error(lastError || "Gemini rejected the try-on");

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  };
  const part = json.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data);
  const data = part?.inlineData?.data;
  if (!data) throw new Error("Gemini returned no image");
  return {
    bytes: fromBase64(data),
    contentType: part?.inlineData?.mimeType ?? "image/png",
    detail: usedModel,
  };
}

/**
 * Drapr's own Gemini key, shared by everyone. Deliberately a different variable
 * from the GEMINI_API_KEY that powers tagging: chat and vision have free quota,
 * image generation has none, so the tagging key must not arm this engine and
 * make every render pay a round trip only to be refused.
 */
const geminiSharedProvider: TryOnProvider = {
  id: "gemini_shared",
  label: "Drapr Studio",
  isAvailable: () => Boolean(process.env["GEMINI_IMAGE_API_KEY"]),
  run: async (input) => {
    const key = process.env["GEMINI_IMAGE_API_KEY"];
    if (!key) throw new Error("Drapr Studio is not configured");
    return runGemini(key, input);
  },
};

const geminiProvider: TryOnProvider = {
  id: "gemini_byok",
  label: "Gemini (your key)",
  isAvailable: (input) => Boolean(input.geminiKey),
  run: async (input) => {
    const key = input.geminiKey;
    if (!key) throw new Error("No Gemini key saved");
    return runGemini(key, input);
  },
};

/* ------------------------------------------------------------------ */
/* OpenAI, using the visitor's own key.                                */
/* ------------------------------------------------------------------ */

const openaiProvider: TryOnProvider = {
  id: "openai_byok",
  label: "OpenAI (your key)",
  isAvailable: (input) => Boolean(input.openaiKey),
  run: async (input) => {
    const key = input.openaiKey;
    if (!key) throw new Error("No OpenAI key saved");

    const pieces = pieceList(input);
    const [personBlob, ...garmentBlobs] = await Promise.all([
      fetchAsBlob(input.personUrl),
      ...pieces.map((piece) => fetchAsBlob(piece.url)),
    ]);

    const form = new FormData();
    form.append("model", "gpt-image-1");
    const unsupported = [personBlob, ...garmentBlobs].find((blob) =>
      /avif|heic|heif/i.test(blob?.type ?? ""),
    );
    if (unsupported) {
      throw new Error(
        "OpenAI cannot read AVIF/HEIC images. Re-upload that piece as JPEG, PNG or WebP.",
      );
    }
    form.append("image[]", personBlob!, "person.png");
    garmentBlobs.forEach((blob, index) => form.append("image[]", blob, `garment-${index + 1}.png`));
    form.append("size", "1024x1536");
    form.append("prompt", buildTryOnPrompt(input));

    const res = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) {
      const detail = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      throw new Error(detail?.error?.message ?? `OpenAI rejected the request (${res.status})`);
    }
    const json = (await res.json()) as { data?: Array<{ b64_json?: string }> };
    const b64 = json.data?.[0]?.b64_json;
    if (!b64) throw new Error("OpenAI returned no image");
    return { bytes: fromBase64(b64), contentType: "image/png" };
  },
};

const providers: Record<TryOnEngine, TryOnProvider> = {
  gemini_shared: geminiSharedProvider,
  lovable_ai: lovableProvider,
  mock: mockProvider,
  hf_spaces: hfProvider,
  openai_byok: openaiProvider,
  gemini_byok: geminiProvider,
};

export function providerLabel(engine: TryOnEngine): string {
  return providers[engine].label;
}

/** Ordered fallback chain, starting from the visitor's preferred engine. */
export function buildChain(requested: TryOnEngine, input: TryOnInput): TryOnProvider[] {
  // Closets that picked the retired mock get the default engine instead.
  const preferred: TryOnEngine = requested === "mock" ? "gemini_shared" : requested;
  // A try-on should never fail while any engine can render it, so every
  // available engine is in the chain; only the order changes.
  const ownFirst =
    Boolean(input.geminiKey || input.openaiKey) ||
    preferred === "gemini_byok" ||
    preferred === "openai_byok";

  // Own-key users: their keys, then the free Spaces, then Drapr's engines.
  // Everyone else: Drapr's Gemini, Lovable's credits, then the free Spaces.
  const order: TryOnEngine[] = ownFirst
    ? [preferred, "gemini_byok", "openai_byok", "hf_spaces", "gemini_shared", "lovable_ai"]
    : [preferred, "gemini_shared", "lovable_ai", "hf_spaces", "gemini_byok", "openai_byok"];
  const seen = new Set<TryOnEngine>();
  const chain: TryOnProvider[] = [];
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    const provider = providers[id];
    if (provider.isAvailable(input)) chain.push(provider);
  }
  return chain;
}

export type RunResult = {
  output: TryOnOutput;
  engine: TryOnEngine;
  attempted: string[];
  failures: Array<{ engine: TryOnEngine; message: string }>;
};

export async function runChain(preferred: TryOnEngine, input: TryOnInput): Promise<RunResult> {
  const chain = buildChain(preferred, input);
  const attempted: string[] = [];
  const failures: Array<{ engine: TryOnEngine; message: string }> = [];
  let lastError: unknown;

  for (const provider of chain) {
    attempted.push(provider.id);
    try {
      const output = await provider.run(input);
      return { output, engine: provider.id, attempted, failures };
    } catch (error) {
      lastError = error;
      failures.push({
        engine: provider.id,
        message: error instanceof Error ? error.message : String(error),
      });
      console.error(`[tryon] ${provider.id} failed`, error);
    }
  }
  throw new Error(
    failures.map((f) => `${f.engine}: ${f.message}`).join(" · ") ||
      (lastError instanceof Error ? lastError.message : "Every try-on engine failed"),
  );
}
