/**
 * Client-side garment background removal.
 *
 * Two models run entirely in the browser via transformers.js, so no image
 * leaves the device for this step and there is no token cost:
 * - BiRefNet lite (MIT) draws the clean outline of whatever the photo is of:
 *   no holes, sharp edges.
 * - segformer b2 clothes says which part of that is the garment, so a shop
 *   photo's model (skin, hair, a watch) can be left out.
 * Both are lazy-loaded on first use and cached by the browser after that.
 */

const MAX_EDGE = 1024;

/**
 * Loaded from the CDN in the browser, never installed: as an npm dependency it
 * dragged onnxruntime-node (~210 MB) into the server bundle, which made every
 * cold start seconds slower. Pinned to an exact version.
 */
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.2.0/+esm";
/** ~115 MB once (fp16). MIT licensed. */
const MATTE_MODEL = "onnx-community/BiRefNet_lite-ONNX";
/** ~29 MB once (8-bit); far fewer holes than the b0 model it replaced. */
const CLOTHES_MODEL = "Xenova/segformer_b2_clothes";

type Transformers = {
  env: { allowLocalModels: boolean };
  pipeline: (task: string, model: string, options: { device: string; dtype?: string }) => Promise<unknown>;
};
type Segment = { label: string; mask: { data: Uint8Array | number[]; width: number; height: number } };
/** transformers.js RawImage, as much of it as is used here. */
type Matte = { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number };

const gpu = typeof navigator !== "undefined" && "gpu" in navigator;

function lazy<T>(load: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | null = null;
  return () => {
    promise ??= load().catch((error) => {
      promise = null;
      throw error;
    });
    return promise;
  };
}

/**
 * BiRefNet only runs where it fits. Its WebGPU shaders need 11 storage buffers
 * per stage and many GPUs allow 10 (phones, Chromium on a Mac); on the CPU it
 * runs out of memory. A failed run also breaks every later model run in the
 * page, so it is never tried on a GPU that can't hold it. Without it the
 * clothes model's own outline is used.
 */
const matteFits = lazy(async () => {
  if (!gpu) return false;
  type Gpu = { requestAdapter: () => Promise<{ limits: { maxStorageBuffersPerShaderStage: number } } | null> };
  const adapter = await (navigator as unknown as { gpu: Gpu }).gpu.requestAdapter().catch(() => null);
  return (adapter?.limits.maxStorageBuffersPerShaderStage ?? 0) >= 11;
});
let matteBroken = false;

const getLibrary = lazy(async () => {
  const library = (await import(/* @vite-ignore */ TRANSFORMERS_URL)) as Transformers;
  library.env.allowLocalModels = false;
  return library;
});

const getSegmenter = lazy(async () => {
  const { pipeline } = await getLibrary();
  return (await pipeline("image-segmentation", CLOTHES_MODEL, {
    device: gpu ? "webgpu" : "wasm",
    dtype: gpu ? "fp16" : "q8",
  })) as (input: string) => Promise<Segment[]>;
});

const getRemover = lazy(async () => {
  const { pipeline } = await getLibrary();
  return (await pipeline("background-removal", MATTE_MODEL, {
    device: "webgpu",
    dtype: "fp16",
  })) as (input: string) => Promise<Matte>;
});

const segment = async (canvas: HTMLCanvasElement) => (await getSegmenter())(canvas.toDataURL("image/png"));

function drawToCanvas(image: HTMLImageElement) {
  const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser blocked image processing");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read that image"));
    image.src = dataUrl;
  });
}

/** The outline's alpha (0-255) at the canvas size, or null where BiRefNet can't run. */
async function matteOf(canvas: HTMLCanvasElement): Promise<Uint8ClampedArray | null> {
  if (matteBroken || !(await matteFits())) return null;
  const cut = await (async () => (await getRemover())(canvas.toDataURL("image/png")))().catch((error) => {
    console.warn("[cutout] outline model failed, using the clothes model alone", error);
    matteBroken = true;
    return null;
  });
  if (!cut) return null;
  const { width, height } = canvas;
  if (cut.width === width && cut.height === height && cut.channels === 4) {
    const alpha = new Uint8ClampedArray(width * height);
    for (let i = 0; i < alpha.length; i += 1) alpha[i] = cut.data[i * 4 + 3]!;
    return alpha;
  }
  // Different size (shouldn't happen): scale the alpha through a canvas.
  const rgba = new Uint8ClampedArray(cut.width * cut.height * 4);
  for (let i = 0; i < cut.width * cut.height; i += 1) rgba[i * 4 + 3] = cut.data[i * cut.channels + cut.channels - 1]!;
  return resizeAlpha(rgba, cut.width, cut.height, width, height);
}

function resizeAlpha(rgba: Uint8ClampedArray<ArrayBuffer>, w: number, h: number, toW: number, toH: number) {
  const from = document.createElement("canvas");
  from.width = w;
  from.height = h;
  from.getContext("2d")!.putImageData(new ImageData(rgba, w, h), 0, 0);
  const to = document.createElement("canvas");
  to.width = toW;
  to.height = toH;
  const ctx = to.getContext("2d")!;
  ctx.drawImage(from, 0, 0, toW, toH);
  const data = ctx.getImageData(0, 0, toW, toH).data;
  const alpha = new Uint8ClampedArray(toW * toH);
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = data[i * 4 + 3]!;
  return alpha;
}

/** Blurs a 0-255 mask on a canvas (radius in px). */
function blurMask(mask: ArrayLike<number>, width: number, height: number, radius: number) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) rgba[i * 4 + 3] = mask[i]!;
  const from = document.createElement("canvas");
  from.width = width;
  from.height = height;
  from.getContext("2d")!.putImageData(new ImageData(rgba, width, height), 0, 0);
  const to = document.createElement("canvas");
  to.width = width;
  to.height = height;
  const ctx = to.getContext("2d")!;
  ctx.filter = `blur(${radius}px)`;
  ctx.drawImage(from, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0; i < out.length; i += 1) out[i] = data[i * 4 + 3]!;
  return out;
}

/**
 * The garment's area from the clothes model, without its speckle: blurred so
 * small holes close and the edge reaches the real one, then softened. The
 * outline (matte) decides the actual edge.
 */
export function garmentRegion(
  masks: ArrayLike<number>[],
  width: number,
  height: number,
  blur: (mask: ArrayLike<number>, w: number, h: number, radius: number) => ArrayLike<number> = blurMask,
): Uint8ClampedArray {
  const union = new Uint8ClampedArray(width * height);
  for (const data of masks) for (let i = 0; i < union.length; i += 1) union[i] = Math.max(union[i]!, Number(data[i] ?? 0));
  const spread = blur(union, width, height, Math.max(2, width * 0.012));
  const solid = new Uint8ClampedArray(width * height);
  for (let i = 0; i < solid.length; i += 1) solid[i] = spread[i]! > 90 ? 255 : 0;
  return Uint8ClampedArray.from(blur(solid, width, height, 1.5));
}

/** A model wearing it: enough skin, hair or face that the garment must be picked out. */
const PERSON = ["Face", "Hair", "Left-arm", "Right-arm", "Left-leg", "Right-leg"];
function hasPerson(segments: Segment[], pixels: number) {
  let count = 0;
  for (const segment of segments) {
    if (!PERSON.includes(segment.label)) continue;
    for (let i = 0; i < pixels; i += 1) if (Number(segment.mask.data[i] ?? 0) > 127) count += 1;
  }
  return count > pixels * 0.01;
}

/**
 * Returns a PNG data URL with the background made transparent.
 * Throws if the model or the browser can't do the work - callers should fall
 * back to the original image.
 */
export async function removeBackground(dataUrl: string): Promise<string> {
  const image = await loadImage(dataUrl);
  const { canvas, ctx } = drawToCanvas(image);
  const { width, height } = canvas;
  const alpha =
    (await matteOf(canvas)) ??
    garmentRegion(
      (await segment(canvas)).filter((s) => s.label !== "Background").map((s) => s.mask.data),
      width,
      height,
    );
  const frame = ctx.getImageData(0, 0, width, height);
  let kept = 0;
  for (let i = 0; i < alpha.length; i += 1) {
    frame.data[i * 4 + 3] = alpha[i]!;
    if (alpha[i]! > 127) kept += 1;
  }
  if (kept === 0) throw new Error("Nothing to cut out");
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Which segformer clothes classes make up each wardrobe category. */
const CATEGORY_LABELS: Record<string, string[]> = {
  tops: ["Upper-clothes"],
  outerwear: ["Upper-clothes"],
  dresses: ["Dress", "Upper-clothes", "Skirt"],
  bottoms: ["Pants", "Skirt"],
  footwear: ["Left-shoe", "Right-shoe"],
  caps: ["Hat"],
  eyewear: ["Sunglasses"],
  bags: ["Bag"],
  accessories: ["Scarf", "Belt"],
  // jewellery and watches have no class - they stay plain crops.
};

/**
 * Keeps only the garment: the clothing classes for this category, without the
 * model's skin, hair, face, accessories or the background, so a try-on can't
 * copy the model's body or watch. A photo of just the piece (a flat-lay, a
 * hanger) keeps the whole outline. PNG with transparency. Throws when the
 * category has no clothing class (jewellery, watches) or too little is found.
 */
export async function isolateGarment(dataUrl: string, category: string): Promise<string> {
  const labels = CATEGORY_LABELS[category];
  if (!labels?.length) throw new Error("No garment class for this category");
  const image = await loadImage(dataUrl);
  const { canvas, ctx } = drawToCanvas(image);
  const { width, height } = canvas;
  const segments = await segment(canvas);
  const matte = await matteOf(canvas);

  // On a model: just this category's classes. A flat-lay: the whole outline.
  const person = hasPerson(segments, width * height);
  const keep = segments.filter((segment) => (person ? labels.includes(segment.label) : segment.label !== "Background"));
  if (keep.length === 0) throw new Error("Couldn't find the garment");
  const region = person || !matte ? garmentRegion(keep.map((segment) => segment.mask.data), width, height) : null;
  const alpha: ArrayLike<number> =
    matte && region ? matte.map((value, i) => (value * region[i]!) / 255) : (matte ?? region!);

  const frame = ctx.getImageData(0, 0, width, height);
  let kept = 0;
  for (let i = 0; i < width * height; i += 1) {
    frame.data[i * 4 + 3] = alpha[i]!;
    if (alpha[i]! > 127) kept += 1;
  }
  // Less than 3% of the frame is a mis-read, not a garment: keep the photo.
  if (kept < width * height * 0.03) throw new Error("Garment too small to trust");
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Cuts each piece out of one outfit photo: crops to its [ymin,xmin,ymax,xmax]
 * box (0-1000) and, when `cutout` is on, keeps only that garment's pixels so a
 * shirt crop doesn't carry the trousers below it. The models run once for all
 * pieces; if they can't run, every piece still gets its plain crop.
 */
export async function cutPieces(
  dataUrl: string,
  pieces: Array<{ category: string; box: [number, number, number, number] | null }>,
  cutout: boolean,
): Promise<string[]> {
  const image = await loadImage(dataUrl);
  const { canvas, ctx } = drawToCanvas(image);
  const { width, height } = canvas;

  let segments: Segment[] = [];
  let matte: Uint8ClampedArray | null = null;
  if (cutout) {
    try {
      segments = await segment(canvas);
      matte = await matteOf(canvas);
    } catch {
      segments = [];
      matte = null;
    }
  }
  const frame = ctx.getImageData(0, 0, width, height);

  return pieces.map(({ category, box }) => {
    // A little breathing room around the model's tight box.
    const [y0, x0, y1, x1] = box ?? [0, 0, 1000, 1000];
    const padX = (x1 - x0) * 0.04;
    const padY = (y1 - y0) * 0.04;
    const left = Math.max(0, Math.floor(((x0 - padX) / 1000) * width));
    const top = Math.max(0, Math.floor(((y0 - padY) / 1000) * height));
    const right = Math.min(width, Math.ceil(((x1 + padX) / 1000) * width));
    const bottom = Math.min(height, Math.ceil(((y1 + padY) / 1000) * height));
    const w = Math.max(1, right - left);
    const h = Math.max(1, bottom - top);

    const crop = document.createElement("canvas");
    crop.width = w;
    crop.height = h;
    const cropCtx = crop.getContext("2d")!;
    const pixels = cropCtx.createImageData(w, h);

    const labels = CATEGORY_LABELS[category] ?? [];
    const masks = segments.filter((segment) => labels.includes(segment.label)).map((s) => s.mask.data);
    // The clothes model picks the garment; the outline gives it clean edges.
    const mask = masks.length
      ? garmentRegion(masks, width, height).map((v, i) => (matte ? (v * matte[i]!) / 255 : v))
      : null;
    // Source alpha is kept, so an already cut-out upload stays transparent.
    const plain = new Uint8ClampedArray(w * h);
    let kept = 0;
    let transparent = false;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const from = (top + y) * width + (left + x);
        const to = (y * w + x) * 4;
        pixels.data[to] = frame.data[from * 4]!;
        pixels.data[to + 1] = frame.data[from * 4 + 1]!;
        pixels.data[to + 2] = frame.data[from * 4 + 2]!;
        plain[y * w + x] = frame.data[from * 4 + 3]!;
        let alpha = plain[y * w + x]!;
        if (mask) {
          if (mask[from]! > 127) kept += 1;
          alpha = Math.min(alpha, mask[from]!);
        }
        pixels.data[to + 3] = alpha;
        if (alpha < 255) transparent = true;
      }
    }

    // A garment fills a good part of its own tight box. A mask that keeps less
    // than a quarter of it missed (on a flat lay the person-trained clothes model
    // kept a thin strip of a shirt), so fall back to the plain crop.
    if (mask && kept < w * h * 0.25) {
      transparent = false;
      for (let i = 0; i < plain.length; i += 1) {
        pixels.data[i * 4 + 3] = plain[i]!;
        if (plain[i]! < 255) transparent = true;
      }
    }
    cropCtx.putImageData(pixels, 0, 0);
    return transparent ? crop.toDataURL("image/png") : crop.toDataURL("image/jpeg", 0.9);
  });
}
