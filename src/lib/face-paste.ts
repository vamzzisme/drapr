/**
 * Puts the wearer's real face back onto a Drapr Free render.
 *
 * FLUX.2 [klein] only sees a small copy of the photo, so it redraws the face
 * and the likeness drifts. Here, in the browser, the face is found in both
 * images, the original is scaled and moved onto the render's face, and faded
 * in from the chin up. The neck and clothes stay the render's. Free, and the
 * photo never leaves the device for this step.
 */

const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

type Box = { x: number; y: number; w: number; h: number };
type Detector = {
  detect(image: HTMLImageElement): { detections: Array<{ boundingBox?: { originX: number; originY: number; width: number; height: number }; categories?: Array<{ score: number }> }> };
};

let detectorPromise: Promise<Detector> | null = null;

function getDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const vision = (await import(/* @vite-ignore */ `${MEDIAPIPE}/vision_bundle.mjs`)) as {
      FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
      FaceDetector: { createFromOptions(files: unknown, options: unknown): Promise<Detector> };
    };
    const files = await vision.FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
    return vision.FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL },
      runningMode: "IMAGE",
      minDetectionConfidence: 0.5,
    });
  })().catch((error) => {
    detectorPromise = null;
    throw error;
  });
  return detectorPromise;
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Couldn't read an image"));
    image.src = src;
  });
}

/** The biggest confident face, or null. */
function largestFace(detector: Detector, image: HTMLImageElement): Box | null {
  const boxes = detector
    .detect(image)
    .detections.filter((d) => (d.categories?.[0]?.score ?? 0) >= 0.5 && d.boundingBox)
    .map((d) => d.boundingBox!)
    .map((b) => ({ x: b.originX, y: b.originY, w: b.width, h: b.height }));
  return boxes.sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null;
}

/**
 * Where the original face lands on the render, or null when the two faces
 * don't plausibly match (different pose or framing): then the render stays.
 */
export function alignFaces(original: Box, render: Box, renderSize: { w: number; h: number }) {
  const scale = render.w / original.w;
  const aspect = (render.h / render.w) / (original.h / original.w);
  const faceShare = render.w / renderSize.w;
  if (scale < 0.25 || scale > 4 || aspect < 0.8 || aspect > 1.25 || faceShare < 0.04) return null;
  return {
    scale,
    dx: render.x + render.w / 2 - scale * (original.x + original.w / 2),
    dy: render.y + render.h / 2 - scale * (original.y + original.h / 2),
  };
}

/**
 * Returns the render with the original face blended in, as a JPEG data URL,
 * or null when it can't be done safely (no face found, or faces don't line up).
 */
export async function pasteFace(personSrc: string, renderSrc: string): Promise<string | null> {
  const [detector, person, render] = await Promise.all([getDetector(), load(personSrc), load(renderSrc)]);
  const from = largestFace(detector, person);
  const to = largestFace(detector, render);
  if (!from || !to) return null;
  const W = render.naturalWidth;
  const H = render.naturalHeight;
  const fit = alignFaces(from, to, { w: W, h: H });
  if (!fit) return null;

  // The original photo, scaled and moved so its face sits on the render's face.
  const face = document.createElement("canvas");
  face.width = W;
  face.height = H;
  const fctx = face.getContext("2d")!;
  fctx.drawImage(person, fit.dx, fit.dy, person.naturalWidth * fit.scale, person.naturalHeight * fit.scale);

  // Face oval only (forehead to chin, cheek to cheek): hair, ears and the
  // background stay the render's, so the original photo's wall never shows.
  // Cut at the chin first, blur after, so the edge fades instead of a line.
  const shape = document.createElement("canvas");
  shape.width = W;
  shape.height = H;
  const sctx = shape.getContext("2d")!;
  sctx.fillStyle = "#fff";
  sctx.beginPath();
  sctx.ellipse(to.x + to.w / 2, to.y + to.h * 0.45, to.w * 0.48, to.h * 0.62, 0, 0, Math.PI * 2);
  sctx.fill();
  sctx.clearRect(0, to.y + to.h * 1.0, W, H);

  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  const mctx = mask.getContext("2d")!;
  mctx.filter = `blur(${Math.max(2, to.w * 0.06)}px)`;
  mctx.drawImage(shape, 0, 0);

  fctx.globalCompositeOperation = "destination-in";
  fctx.drawImage(mask, 0, 0);

  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d")!;
  octx.drawImage(render, 0, 0);
  octx.drawImage(face, 0, 0);
  return out.toDataURL("image/jpeg", 0.92);
}
