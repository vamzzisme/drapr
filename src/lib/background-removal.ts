/**
 * Client-side garment background removal.
 *
 * Runs a small segmentation model entirely in the browser via transformers.js,
 * so no image ever leaves the device for this step and there is no token cost.
 * The model is lazy-loaded on first use only.
 */

const MAX_EDGE = 1024;

let segmenterPromise: Promise<unknown> | null = null;

async function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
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
 * Throws if the model or the browser can't do the work — callers should fall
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
