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
Size every garment to those measurements exactly. Hemlines, waistbands, sleeve length, shoulder seams, bust darts and the break of trousers must land where they would on a body of these proportions — never on a generic or slimmed-down figure.
Do not reshape, slim, lengthen or otherwise alter the person's body to suit the clothes; alter the clothes to suit the body.`;
}

/** Builds one prompt covering every selected piece plus fit guidance. */
export function buildTryOnPrompt(input: TryOnInput): string {
  const pieces = pieceList(input);
  const manifest = pieces
    .map(
      (piece, index) =>
        `Image ${index + 2}: ${piece.description || "clothing item"} — wear it on the ${SLOT_WORDS[piece.slot]}.`,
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

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

/* ------------------------------------------------------------------ */
/* Mock — free, instant, offline. Builds a self-contained SVG preview. */
/* ------------------------------------------------------------------ */

const mockProvider: TryOnProvider = {
  id: "mock",
  label: "Studio Mock",
  isAvailable: () => true,
  run: async (input) => {
    const [person, garment] = await Promise.all([
      fetchAsDataUrl(input.personUrl),
      fetchAsDataUrl(input.garmentUrl),
    ]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="768" height="1024" viewBox="0 0 768 1024">
  <rect width="768" height="1024" fill="#f5f3ee"/>
  <image href="${person}" x="0" y="0" width="768" height="1024" preserveAspectRatio="xMidYMid slice"/>
  <g opacity="0.82">
    <image href="${garment}" x="184" y="286" width="400" height="480" preserveAspectRatio="xMidYMid meet" style="mix-blend-mode:multiply"/>
  </g>
  <rect x="0" y="944" width="768" height="80" fill="#0d0d0d"/>
  <text x="32" y="992" fill="#f5f3ee" font-family="monospace" font-size="20" letter-spacing="6">STUDIO MOCK — PREVIEW COMPOSITE</text>
</svg>`;
    return { bytes: encodeUtf8(svg), contentType: "image/svg+xml" };
  },
};

/* ------------------------------------------------------------------ */
/* Lovable AI — generative try-on, drapes the garment on the person.   */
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
      if (res.status === 429) throw new Error("Try-on is rate limited right now — try again shortly");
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
/* Hugging Face Spaces — free tier, queued, garment faithful.          */
/* ------------------------------------------------------------------ */

const HF_DEFAULT_SPACE = "yisol/IDM-VTON";
const HF_DEFAULT_ENDPOINT = "tryon";

function hfBase(): string {
  const space = (process.env["HF_SPACE_ID"] ?? HF_DEFAULT_SPACE).replace(/[/_.]/g, "-");
  return `https://${space.toLowerCase()}.hf.space`;
}

function hfHeaders(): Record<string, string> {
  const token = process.env["HF_TOKEN"];
  return token ? { authorization: `Bearer ${token}` } : {};
}

async function hfUpload(base: string, blob: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("files", blob, filename);
  const res = await fetch(`${base}/gradio_api/upload`, {
    method: "POST",
    headers: hfHeaders(),
    body: form,
  });
  if (!res.ok) throw new Error(`Space upload rejected (${res.status})`);
  const paths = (await res.json()) as string[];
  if (!paths?.[0]) throw new Error("Space upload returned no file path");
  return paths[0];
}

function filePayload(path: string) {
  return { path, meta: { _type: "gradio.FileData" } };
}

async function hfReadEvent(base: string, endpoint: string, eventId: string): Promise<unknown[]> {
  const res = await fetch(`${base}/gradio_api/call/${endpoint}/${eventId}`, {
    headers: hfHeaders(),
  });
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
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (event === "error") throw new Error("The free try-on space returned an error");
      if (event !== "complete") continue;
      return JSON.parse(raw) as unknown[];
    }
  }
  throw new Error("The free try-on space closed before finishing");
}

function extractUrl(result: unknown, base: string): string {
  const stack: unknown[] = [result];
  while (stack.length) {
    const node = stack.pop();
    if (typeof node === "string" && /^https?:\/\//.test(node)) return node;
    if (Array.isArray(node)) stack.push(...node);
    else if (node && typeof node === "object") {
      const record = node as Record<string, unknown>;
      if (typeof record["url"] === "string") return record["url"] as string;
      if (typeof record["path"] === "string") {
        return `${base}/gradio_api/file=${record["path"] as string}`;
      }
      stack.push(...Object.values(record));
    }
  }
  throw new Error("The free try-on space returned no image");
}

const hfProvider: TryOnProvider = {
  id: "hf_spaces",
  label: "Hugging Face Spaces",
  isAvailable: () => true,
  run: async (input) => {
    const base = hfBase();
    const endpoint = process.env["HF_SPACE_ENDPOINT"] ?? HF_DEFAULT_ENDPOINT;

    const [personBlob, garmentBlob] = await Promise.all([
      fetchAsBlob(input.personUrl),
      fetchAsBlob(input.garmentUrl),
    ]);
    const [personPath, garmentPath] = await Promise.all([
      hfUpload(base, personBlob, "person.jpg"),
      hfUpload(base, garmentBlob, "garment.jpg"),
    ]);

    const payload = {
      data: [
        { background: filePayload(personPath), layers: [], composite: null },
        filePayload(garmentPath),
        input.garmentDescription,
        true,
        false,
        30,
        42,
      ],
    };

    const submit = await fetch(`${base}/gradio_api/call/${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...hfHeaders() },
      body: JSON.stringify(payload),
    });
    if (!submit.ok) throw new Error(`The free try-on space is busy (${submit.status})`);
    const { event_id: eventId } = (await submit.json()) as { event_id?: string };
    if (!eventId) throw new Error("The free try-on space did not queue the job");

    const result = await hfReadEvent(base, endpoint, eventId);
    const url = extractUrl(result, base);
    const image = await fetch(url, { headers: hfHeaders() });
    if (!image.ok) throw new Error("Could not download the try-on result");
    const buffer = await image.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      contentType: image.headers.get("content-type") ?? "image/png",
    };
  },
};

/* ------------------------------------------------------------------ */
/* Gemini, using the visitor's own Google AI Studio key.               */
/* Same image model Lovable AI uses, on Google's free tier.            */
/* ------------------------------------------------------------------ */

// Google retires pinned model ids for new keys; try current ones in order.
const GEMINI_IMAGE_MODELS = [
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-image-preview",
  "gemini-3-pro-image-preview",
  "gemini-2.0-flash-preview-image-generation",
];

function tryOnPrompt(description: string): string {
  return `Virtual try-on. The FIRST image is a photo of a person. The SECOND image is a garment (${description || "clothing item"}).
Generate a single photorealistic image of the SAME person from the first image now wearing that garment.
Keep the person's face, hair, skin tone, body proportions, pose, camera angle, lighting and background exactly as in the first photo.
The garment must be worn on the body: drape it naturally with realistic folds, wrinkles, shadows and fit around the shoulders, chest, sleeves and torso, replacing whatever they were wearing on that layer.
Match the garment's exact colour, pattern, print, texture, collar, buttons and cut.
Do NOT paste, overlay or collage the flat garment image on top of the photo. No text, labels, borders or watermarks. Output only the final image.`;
}

function splitDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const [header, payload] = dataUrl.split(",", 2);
  return {
    mimeType: header?.slice(5).split(";")[0] || "image/jpeg",
    data: payload ?? "",
  };
}

const geminiProvider: TryOnProvider = {
  id: "gemini_byok",
  label: "Gemini (your key)",
  isAvailable: (input) => Boolean(input.geminiKey),
  run: async (input) => {
    const key = input.geminiKey;
    if (!key) throw new Error("No Gemini key saved");

    const [person, garment] = await Promise.all([
      fetchAsDataUrl(input.personUrl),
      fetchAsDataUrl(input.garmentUrl),
    ]);

    const body = JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: tryOnPrompt(input.garmentDescription) },
            { inlineData: splitDataUrl(person) },
            { inlineData: splitDataUrl(garment) },
          ],
        },
      ],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    });

    let res: Response | null = null;
    let lastError = "";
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
        break;
      }
      const detail = (await attempt.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      lastError = detail?.error?.message ?? `Gemini rejected the try-on (${attempt.status})`;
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
    return { bytes: fromBase64(data), contentType: part?.inlineData?.mimeType ?? "image/png" };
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

    const [personBlob, garmentBlob] = await Promise.all([
      fetchAsBlob(input.personUrl),
      fetchAsBlob(input.garmentUrl),
    ]);

    const form = new FormData();
    form.append("model", "gpt-image-1");
    form.append("image[]", personBlob, "person.png");
    form.append("image[]", garmentBlob, "garment.png");
    form.append("size", "1024x1536");
    form.append(
      "prompt",
      `Photorealistic virtual try-on. Dress the person in the first image in the garment from the second image (${input.garmentDescription}). Keep the person's face, body proportions, pose, skin tone, hair and background exactly as they are. Match the garment's colour, print, texture and cut faithfully. Studio editorial lighting, full body, no text or watermarks.`,
    );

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
export function buildChain(preferred: TryOnEngine, input: TryOnInput): TryOnProvider[] {
  const order: TryOnEngine[] = [
    preferred,
    "lovable_ai",
    "gemini_byok",
    "openai_byok",
    "hf_spaces",
    "mock",
  ];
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
