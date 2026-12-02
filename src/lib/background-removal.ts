/**
 * Client-side garment background removal.
 *
 * Runs a small segmentation model entirely in the browser via transformers.js,
 * so no image ever leaves the device for this step and there is no token cost.
 * The model is lazy-loaded on first use only.
 */

const MAX_EDGE = 1024;

/**
 * Loaded from the CDN in the browser, never installed: as an npm dependency it
 * dragged onnxruntime-node (~210 MB) into the server bundle, which made every
 * cold start seconds slower. Pinned to an exact version.
 */
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.2.0/+esm";

type Transformers = {
  env: { allowLocalModels: boolean };
  pipeline: (task: string, model: string, options: { device: string }) => Promise<unknown>;
};

let segmenterPromise: Promise<unknown> | null = null;

async function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { pipeline, env } = (await import(/* @vite-ignore */ TRANSFORMERS_URL)) as Transformers;
      env.allowLocalModels = false;
      return pipeline("image-segmentation", "Xenova/segformer_b0_clothes", {
        device: "webgpu" in navigator ? "webgpu" : "wasm",
      });
    })().catch((error) => {
      segmenterPromise = null;
      throw error;
    });
  }
  return segmenterPromise;
}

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

type Segment = { label: string; mask: { data: Uint8Array | number[]; width: number; height: number } };

/**
 * Returns a PNG data URL with the background made transparent.
 * Throws if the model or the browser can't do the work - callers should fall
 * back to the original image.
 */
export async function removeBackground(dataUrl: string): Promise<string> {
  const segmenter = (await getSegmenter()) as (input: string) => Promise<Segment[]>;
  const image = await loadImage(dataUrl);
  const { canvas, ctx } = drawToCanvas(image);

  const result = await segmenter(canvas.toDataURL("image/png"));
  if (!Array.isArray(result) || result.length === 0) throw new Error("Segmentation returned nothing");

  // Everything that isn't "Background" is kept.
  const keep = result.filter((segment) => !/^background$/i.test(segment.label));
  if (keep.length === 0) throw new Error("Nothing to cut out");

  const { width, height } = canvas;
  const frame = ctx.getImageData(0, 0, width, height);

  const alpha = new Float32Array(width * height);
  for (const segment of keep) {
    const mask = segment.mask;
    for (let i = 0; i < alpha.length; i += 1) {
      // masks come back at canvas resolution from transformers.js
      const value = Number(mask.data[i] ?? 0) / 255;
      if (value > alpha[i]!) alpha[i] = value;
    }
  }

  for (let i = 0; i < alpha.length; i += 1) {
    frame.data[i * 4 + 3] = Math.round(Math.min(1, alpha[i]!) * 255);
  }
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Which segformer_b0_clothes classes make up each wardrobe category. */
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
 * copy the model's body or watch. PNG with transparency. Throws when the
 * category has no clothing class (jewellery, watches) or too little is found.
 */
export async function isolateGarment(dataUrl: string, category: string): Promise<string> {
  const labels = CATEGORY_LABELS[category];
  if (!labels?.length) throw new Error("No garment class for this category");
  const segmenter = (await getSegmenter()) as (input: string) => Promise<Segment[]>;
  const image = await loadImage(dataUrl);
  const { canvas, ctx } = drawToCanvas(image);
  const segments = await segmenter(canvas.toDataURL("image/png"));
  const keep = segments.filter((segment) => labels.includes(segment.label));
  if (keep.length === 0) throw new Error("Couldn't find the garment");

  const { width, height } = canvas;
  const frame = ctx.getImageData(0, 0, width, height);
  let kept = 0;
  for (let i = 0; i < width * height; i += 1) {
    let alpha = 0;
    for (const segment of keep) alpha = Math.max(alpha, Number(segment.mask.data[i] ?? 0));
    frame.data[i * 4 + 3] = alpha;
    if (alpha > 127) kept += 1;
  }
  // Less than 3% of the frame is a mis-read, not a garment: keep the photo.
  if (kept < width * height * 0.03) throw new Error("Garment too small to trust");
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Cuts each piece out of one outfit photo: crops to its [ymin,xmin,ymax,xmax]
 * box (0-1000) and, when `cutout` is on, keeps only that garment's pixels so a
 * shirt crop doesn't carry the trousers below it. The model runs once for all
 * pieces; if it can't run, every piece still gets its plain crop.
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
  if (cutout) {
    try {
      const segmenter = (await getSegmenter()) as (input: string) => Promise<Segment[]>;
      segments = await segmenter(canvas.toDataURL("image/png"));
    } catch {
      segments = [];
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
        if (masks.length) {
          let mask = 0;
          for (const data of masks) mask = Math.max(mask, Number(data[from] ?? 0));
          if (mask > 127) kept += 1;
          alpha = Math.min(alpha, mask);
        }
        pixels.data[to + 3] = alpha;
        if (alpha < 255) transparent = true;
      }
    }

    // A mask that barely touches the box is a miss - fall back to the plain crop.
    if (masks.length && kept < w * h * 0.03) {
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
