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
  full: "whole body as one dress from shoulders to hem, replacing BOTH the current top and the current trousers, skirt or shorts; nothing of the old top or bottoms may show",
  outer: "over the top layer as an outer layer (jacket or coat), keeping the top visible where it would show",
  accessory: "as an accessory, placed where that kind of item is normally worn",
};

/** Turns saved measurements into fit guidance the image model can act on. */
/**
 * Engines like to "improve" the wearer: slimmer waist, broader shoulders,
 * more muscle. Said on its own line in every prompt; it can't be guaranteed,
 * but a plain, specific rule cuts most of it.
 */
export const KEEP_BODY =
  "Do NOT change the person's body in any way: keep the same height, build, weight, shoulder width, chest, belly, waist, hips, arm and leg thickness, muscle (no added or removed muscle or definition) and proportions as in the person photo. Fit the clothes to that body as it is; never slim it, bulk it up, lengthen it or reshape it. Where the person photo shows the body's outline, the clothes follow that outline.";

/** Engines relight a drape like a studio shot: a deep pink kurta in a night photo came out bright orange. */
export const KEEP_LIGHT =
  "Colour and light: this is a plain unedited photo, not a graded or retouched one. Keep the person photo's own exposure, white balance and contrast everywhere: a dark scene stays dark, and the background and skin keep the same colours and brightness. Light the clothes with that same light, no brighter than the person's skin allows: no glow, no extra flash, no overexposure, no washed-out or pastel cloth. Each piece keeps the hue and depth of colour it has in its own image.";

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
${KEEP_BODY}
${KEEP_LIGHT}
Every piece must be genuinely worn: drape it with realistic folds, wrinkles, shadows, seams and contact with the body, replacing whatever occupied that layer before.
Match each piece's exact colour, pattern, print, texture, collar, buttons, hardware and cut.${fitBrief(input.fit)}${stylingBrief(input.styling)}
Do NOT paste, overlay or collage the flat garment images on top of the photo. No text, labels, borders or watermarks. Output only the final image.`;
}

const MAX_FETCH_BYTES = 12 * 1024 * 1024;
/** A source image that hasn't arrived by now won't; fail and let the next engine try. */
const SOURCE_FETCH_MS = 45_000;

async function fetchAsDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const res = await fetch(url, { signal: AbortSignal.timeout(SOURCE_FETCH_MS) });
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
  const res = await fetch(url, { signal: AbortSignal.timeout(SOURCE_FETCH_MS) });
  if (!res.ok) throw new Error(`Could not read source image (${res.status})`);
  return res.blob();
}

/**
 * Cut-out pieces are PNGs with a transparent background. Engines read
 * transparency as black, so it's laid on white first. Opaque images pass through.
 */
export async function flattenOnWhite(blob: Blob): Promise<Blob> {
  if (!/png|webp/i.test(blob.type)) return blob;
  const { PhotonImage } = await import("@cf-wasm/photon");
  const image = PhotonImage.new_from_byteslice(new Uint8Array(await blob.arrayBuffer()));
  try {
    const pixels = image.get_raw_pixels();
    let transparent = false;
    for (let i = 3; i < pixels.length; i += 4) {
      const a = pixels[i]! / 255;
      if (a >= 1) continue;
      transparent = true;
      pixels[i - 3] = Math.round(pixels[i - 3]! * a + 255 * (1 - a));
      pixels[i - 2] = Math.round(pixels[i - 2]! * a + 255 * (1 - a));
      pixels[i - 1] = Math.round(pixels[i - 1]! * a + 255 * (1 - a));
      pixels[i] = 255;
    }
    if (!transparent) return blob;
    const flat = new PhotonImage(pixels, image.get_width(), image.get_height());
    try {
      return new Blob([flat.get_bytes_jpeg(92) as BlobPart], { type: "image/jpeg" });
    } finally {
      flat.free();
    }
  } finally {
    image.free();
  }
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
/* Drapr Free - FLUX.2 [klein] 4B on Cloudflare Workers AI.            */
/* Free daily allowance, zero data retention, no training on inputs.   */
/* Takes the person plus up to 3 pieces per pass, so a whole outfit    */
/* (top, bottom, outer layer) is drawn together; more pieces (glasses, */
/* jewellery) go on in a further pass over the result.                 */
/* ------------------------------------------------------------------ */

const KLEIN_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
/** Finer and about 11x the cost (about $0.016 a drape); only for drapes that ask for detail. */
const KLEIN_FINE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
/** Workers AI refuses reference images of 512px or more on a side. */
const KLEIN_INPUT_EDGE = 504;
/** Output area: 768x1024 for a portrait photo (4 billing tiles). */
const KLEIN_OUTPUT_PIXELS = 768 * 1024;
const KLEIN_PIECES_PER_PASS = 3;

/** Cloudflare refused for quota: the gentle message, and later requests stop before calling it. */
async function quotaOut(): Promise<Error> {
  const [{ markFreeQuotaOut }, { FREE_QUOTA_OUT }] = await Promise.all([import("../allowance.server"), import("../allowance")]);
  markFreeQuotaOut();
  return new Error(FREE_QUOTA_OUT);
}

function cloudflareAccount(): { account: string; token: string } | null {
  const token = process.env["CLOUDFLARE_AI_TOKEN"];
  const account = process.env["CLOUDFLARE_ACCOUNT_ID"] || process.env["R2_ACCOUNT_ID"];
  return token && account ? { account, token } : null;
}

/** A reference image shrunk under the model's input limit, as JPEG. */
async function kleinImage(bytes: Uint8Array): Promise<{ blob: Blob; width: number; height: number }> {
  const { PhotonImage, resize, SamplingFilter } = await import("@cf-wasm/photon");
  const image = PhotonImage.new_from_byteslice(bytes);
  try {
    const width = image.get_width();
    const height = image.get_height();
    const scale = Math.min(1, KLEIN_INPUT_EDGE / Math.max(width, height));
    const small =
      scale < 1
        ? resize(image, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), SamplingFilter.Lanczos3)
        : image;
    try {
      return {
        blob: new Blob([small.get_bytes_jpeg(90) as BlobPart], { type: "image/jpeg" }),
        width,
        height,
      };
    } finally {
      if (small !== image) small.free();
    }
  } finally {
    image.free();
  }
}

async function clothColourOf(ref: Blob, tag: string | null | undefined): Promise<string | null> {
  const [{ PhotonImage }, { clothColour }] = await Promise.all([import("@cf-wasm/photon"), import("../cloth-colour")]);
  const image = PhotonImage.new_from_byteslice(new Uint8Array(await ref.arrayBuffer()));
  try {
    return clothColour(image.get_raw_pixels(), image.get_width(), image.get_height(), tag);
  } finally {
    image.free();
  }
}

/** Output size with the person photo's shape, in multiples of 16. */
export function kleinOutputSize(width: number, height: number): { width: number; height: number } {
  const aspect = width / height;
  const round16 = (value: number) => Math.max(256, Math.round(value / 16) * 16);
  return {
    width: round16(Math.sqrt(KLEIN_OUTPUT_PIXELS * aspect)),
    height: round16(Math.sqrt(KLEIN_OUTPUT_PIXELS / aspect)),
  };
}

const KLEIN_SLOT: Record<TryOnPiece["slot"], string> = {
  top: "the inner top layer on the upper body, replacing what the person wears there now",
  bottom: "the bottoms, at full length, replacing the trousers, skirt or shorts the person wears now",
  full: "one dress covering the body from the shoulders to its own hem, replacing BOTH the top and the bottoms the person wears now; keep the dress's own length, and show no trace of the old top, trousers, skirt or shorts",
  outer: "the outer layer, worn open over the top so the top still shows at the collar and down the front",
  accessory:
    "an accessory, worn where that item belongs (glasses on the face, necklace at the neck, earrings on the ears, watch or bracelet on the wrist, ring on a finger, cap or hat on the head, bag on the shoulder or in hand, shoes on the feet replacing the ones worn now). If image 0 is a close-up of the face, wrist or feet, keep that framing and show the piece large and in sharp detail",
};

/** Glasses left to the general accessory line ended up hanging from the shirt placket. */
const KLEIN_EYEWEAR =
  "glasses worn ON THE FACE: seen from the front, the lenses sit over both eyes, sized to the face; the arms fold back behind the head out of sight, so nothing sticks out sideways past the face. Add nothing else to the face or ears. Not hanging from the shirt, collar or pocket, not pushed up on the head, not held in a hand";

/** The measured cloth colour, tied to the parts that have it: said of the whole piece, it repainted a maroon dupatta green. */
function clothBrief(cloth: string | null | undefined): string {
  return cloth
    ? ` The parts of it that are ${cloth} in the image stay exactly ${cloth}; parts in a different colour there, such as a contrasting scarf, sleeve, panel or stripe, keep that different colour.`
    : "";
}

/** Klein numbers its images from 0; image 0 is always the person. */
export function kleinPrompt(pieces: TryOnPiece[], fit?: FitProfile | null, styling: string[] = []): string {
  const eyewear = pieces.some((piece) => piece.category === "eyewear");
  const lines = pieces.map(
    (piece, index) =>
      `- Image ${index + 1}: ${piece.description || "a clothing item"}.${clothBrief(piece.cloth)} Wear it as ${piece.category === "eyewear" ? KLEIN_EYEWEAR : KLEIN_SLOT[piece.slot]}.`,
  );
  const keep = eyewear
    ? "Keep the person's face and features, hair, skin tone, body shape, pose, hands, anything they hold, and the background as in image 0; the only change to the face is the new glasses over the eyes."
    : "Keep the person's face, hair, glasses, skin tone, body shape, pose, hands, anything they hold, and the background exactly as in image 0.";
  return `Virtual try-on. Image 0 is a photo of a person. Dress the SAME person from image 0 in these pieces, all worn together:
${lines.join("\n")}
Take only the garment or accessory itself from each image; ignore any model, other clothing or background shown with it.
${keep}
${KEEP_BODY}
Every piece must be genuinely worn, with realistic fit, folds, shadows and seams, and must match its exact colour, pattern, fabric, collar, buttons and pockets.
Copy every colour, pattern and panel from the images, not from the names: a piece with different colours on the body and sleeves keeps them. Keep each piece's exact shade from its image: an off-white stays off-white; never warm it, darken it, yellow it or make it more saturated.${fitBrief(fit)}${stylingBrief(styling)}
${KEEP_LIGHT}
Photorealistic. No text, labels or borders.`;
}

/** How the wearer asked for the pieces to be worn; it overrides the default placement above. */
function stylingBrief(styling: string[] | undefined): string {
  return styling?.length ? `\nHow the pieces are worn (this overrides the placement above):\n${styling.map((line) => `- ${line}`).join("\n")}` : "";
}

/**
 * Redraws one piece whole, laid flat on white, from a photo where it's cut
 * off, folded or overlapped. Parts the photo doesn't show are guessed, so the
 * person always compares it with the original before it replaces anything.
 */
export async function completePieceImage(bytes: Uint8Array, name: string, category: string, length?: string): Promise<Uint8Array> {
  const cf = cloudflareAccount();
  if (!cf) throw new Error("Piece completion isn't set up yet");
  const shoes = category === "footwear";
  const layout = shoes
    ? "a matching pair seen from the side, with laces, panels and the full soles visible, on a wide frame"
    : category === "bottoms"
      ? `front facing up, the waistband, both legs and their hems visible, with ${length ?? "the same leg length as in image 0"}`
      : `front facing up, the collar and full hem visible, with ${length ?? "the same sleeve length as in image 0"}${length === "no sleeves at all" ? "" : ", both sleeves laid out"}`;
  const ref = await kleinImage(new Uint8Array(await (await flattenOnWhite(new Blob([bytes as BlobPart], { type: "image/png" }))).arrayBuffer()));
  const form = new FormData();
  form.append(
    "prompt",
    `Image 0 shows ${name}, possibly cut off, folded or overlapped by other things. Recreate this exact same item as a clean e-commerce flat-lay product photo: the whole item fully visible, laid flat, fully open and smoothed out, ${layout}, centred on a plain white background in soft even daylight. Keep its colour, fabric, stripes or print, panels, stitching, buttons, labels and logos exactly as in image 0. Do not make the sleeves or legs longer or shorter than stated. Nothing else in the frame.`,
  );
  form.append("width", String(shoes ? 1024 : 768));
  form.append("height", String(shoes ? 768 : 1024));
  form.append("input_image_0", ref.blob, "piece.jpg");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.account}/ai/run/${KLEIN_MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cf.token}` },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => null)) as { result?: { image?: string }; errors?: Array<{ message?: string }> } | null;
  const image = json?.result?.image;
  if (!res.ok || !image) {
    const message = json?.errors?.[0]?.message ?? "";
    if (res.status === 429 || /neuron|daily|limit|quota/i.test(message)) throw await quotaOut();
    throw new Error("Couldn't complete this piece. Try again in a minute.");
  }
  return Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
}

const kleinProvider: TryOnProvider = {
  id: "cloudflare_klein",
  label: "Drapr Free",
  isAvailable: () => cloudflareAccount() !== null,
  run: async (input) => {
    const cf = cloudflareAccount();
    if (!cf) throw new Error("Drapr Free is not configured");

    // Garments before accessories, in layering order, so the first pass
    // draws the outfit and later passes only add finishing pieces.
    const order: Record<TryOnPiece["slot"], number> = { full: 0, top: 1, bottom: 2, outer: 3, accessory: 4 };
    const pieces = [...pieceList(input)].sort((a, b) => order[a.slot] - order[b.slot]);
    const [personBlob, ...pieceBlobs] = await Promise.all([
      fetchAsBlob(input.personUrl),
      ...pieces.map((piece) => fetchAsBlob(piece.url)),
    ]);
    const first = await kleinImage(new Uint8Array(await personBlob!.arrayBuffer()));
    const size = kleinOutputSize(first.width, first.height);
    const refs = await Promise.all(
      pieceBlobs.map(async (blob) => (await kleinImage(new Uint8Array(await (await flattenOnWhite(blob)).arrayBuffer()))).blob),
    );

    // Each piece's real shade, read off its photo: the picture alone drifts, and a tagged word is only roughly right.
    await Promise.all(
      pieces.map(async (piece, index) => {
        if (piece.slot === "accessory") return;
        piece.cloth = await clothColourOf(refs[index]!, piece.colour).catch(() => null);
      }),
    );

    const render = async (model: string) => {
    let person = first;
    let result: Uint8Array | null = null;
    for (let start = 0; start < pieces.length; start += KLEIN_PIECES_PER_PASS) {
      const batch = pieces.slice(start, start + KLEIN_PIECES_PER_PASS);
      const form = new FormData();
      form.append("prompt", kleinPrompt(batch, start === 0 ? input.fit : null, input.styling));
      form.append("width", String(size.width));
      form.append("height", String(size.height));
      form.append("input_image_0", person.blob, "person.jpg");
      batch.forEach((_, index) => form.append(`input_image_${index + 1}`, refs[start + index]!, `piece-${index + 1}.jpg`));

      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.account}/ai/run/${model}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cf.token}` },
        body: form,
      });
      const json = (await res.json().catch(() => null)) as {
        result?: { image?: string };
        errors?: Array<{ message?: string; code?: number }>;
      } | null;
      const image = json?.result?.image;
      if (!res.ok || !image) {
        const message = json?.errors?.[0]?.message ?? "";
        if (res.status === 429 || /neuron|daily|limit|quota/i.test(message)) throw await quotaOut();
        throw new Error(`Drapr Free couldn't render this (${res.status}${message ? `: ${message.slice(0, 120)}` : ""})`);
      }
      result = fromBase64(image);
      // The next pass adds its pieces onto this result.
      if (start + KLEIN_PIECES_PER_PASS < pieces.length) person = await kleinImage(result);
    }
    if (!result) throw new Error("Drapr Free had nothing to render");
    return result;
    };

    // The finer model when asked; the fast one if it fails, so a drape never fails for it.
    if (input.fineDetail) {
      try {
        return { bytes: await render(KLEIN_FINE_MODEL), contentType: "image/png", detail: "flux-2-klein-9b" };
      } catch (error) {
        console.warn("[tryon] klein-9b failed, using 4b", error);
      }
    }
    return { bytes: await render(KLEIN_MODEL), contentType: "image/png", detail: "flux-2-klein-4b" };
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

/**
 * The Spaces queue on shared GPUs and can take minutes. Past this, give up so
 * Drapr Free still has time to render before Vercel's 300 s function limit.
 */
const HF_BUDGET_MS = 150_000;

function withBudget<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

const hfProvider: TryOnProvider = {
  id: "hf_spaces",
  label: "Free engine (Hugging Face)",
  isAvailable: () => true,
  run: (input) =>
    withBudget(runHfSpaces(input), HF_BUDGET_MS, "The free Hugging Face engine is too busy right now"),
};

async function runHfSpaces(input: TryOnInput): Promise<TryOnOutput> {
  {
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
      const garmentBlob = await flattenOnWhite(await fetchAsBlob(piece.url));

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
  }
}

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
  cloudflare_klein: kleinProvider,
  gemini_shared: geminiSharedProvider,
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
  // Retired choices (the mock, Lovable AI, the Spaces as a pick) fall back to
  // the free engines.
  const preferred: TryOnEngine =
    requested === "gemini_byok" || requested === "openai_byok" ? requested : "cloudflare_klein";
  // A try-on should never fail while any engine can render it, so every
  // available engine is in the chain; only the order changes.
  const ownFirst = Boolean(input.geminiKey || input.openaiKey) || preferred !== "cloudflare_klein";

  // Drapr Free first, also for a single piece: the Hugging Face Spaces take no
  // prompt, so they can't be told to keep the cloth's colour (a dusty pink kurta
  // came back neon). They cover when Drapr Free fails; the face is put back after.
  const free: TryOnEngine[] = ["cloudflare_klein", "hf_spaces"];

  // Own-key users: their keys, then the free engines. Drapr Studio (Drapr's
  // own Gemini key) runs only if that key is ever set.
  const order: TryOnEngine[] = ownFirst
    ? [preferred, "gemini_byok", "openai_byok", ...free, "gemini_shared"]
    : [...free, "gemini_shared", "gemini_byok", "openai_byok"];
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
