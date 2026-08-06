import type { TryOnEngine, TryOnInput, TryOnOutput, TryOnProvider } from "./types";

const MAX_FETCH_BYTES = 12 * 1024 * 1024;

async function fetchAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read source image (${res.status})`);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_FETCH_BYTES) throw new Error("Source image is too large");
  const contentType = res.headers.get("content-type") ?? "image/jpeg";
  return `data:${contentType};base64,${toBase64(new Uint8Array(buffer))}`;
}

async function fetchAsBlob(url: string): Promise<Blob> {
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
  mock: mockProvider,
  hf_spaces: hfProvider,
  openai_byok: openaiProvider,
};

export function providerLabel(engine: TryOnEngine): string {
  return providers[engine].label;
}

/** Ordered fallback chain, starting from the visitor's preferred engine. */
export function buildChain(preferred: TryOnEngine, input: TryOnInput): TryOnProvider[] {
  const order: TryOnEngine[] = [preferred, "hf_spaces", "openai_byok", "mock"];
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
};

export async function runChain(preferred: TryOnEngine, input: TryOnInput): Promise<RunResult> {
  const chain = buildChain(preferred, input);
  const attempted: string[] = [];
  let lastError: unknown;

  for (const provider of chain) {
    attempted.push(provider.id);
    try {
      const output = await provider.run(input);
      return { output, engine: provider.id, attempted };
    } catch (error) {
      lastError = error;
      console.error(`[tryon] ${provider.id} failed`, error);
    }
  }
  throw new Error(
    lastError instanceof Error ? lastError.message : "Every try-on engine failed",
  );
}
