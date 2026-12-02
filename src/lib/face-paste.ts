/**
 * Puts the wearer's real face back onto a Drapr Free render.
 *
 * FLUX.2 [klein] only sees a small copy of the photo, so it redraws the face
 * and the likeness drifts. Here, in the browser, the wearer's face is found in both
 * images, the original is scaled and moved onto the render's face, and faded
 * in from the chin up. The neck and clothes stay the render's. Free, and the
 * photo never leaves the device for this step.
 */

const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

type Box = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };
/** A detected face: its box, how sure the detector is, and its two eyes. */
export type Face = Box & { score: number; eyes: [Pt, Pt] };
type Detector = {
  detect(image: HTMLCanvasElement): {
    detections: Array<{
      boundingBox?: { originX: number; originY: number; width: number; height: number };
      categories?: Array<{ score: number }>;
      keypoints?: Array<{ x: number; y: number }>;
    }>;
  };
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

function overlap(a: Box, b: Box): number {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}

/** The same face seen in several tiles counts once, at its surest. */
export function distinctFaces(faces: Face[]): Face[] {
  const kept: Face[] = [];
  for (const face of [...faces].sort((a, b) => b.score - a.score)) {
    if (kept.every((other) => overlap(face, other) < 0.3)) kept.push(face);
  }
  return kept;
}

/**
 * Every face in the picture, wherever it is and however small. The detector
 * is a selfie model that only sees faces filling much of its frame, so it
 * looks at square tiles of the whole, half and a quarter of the short side.
 * ponytail: ~100 small detections an image; fine in the browser, once a render.
 */
function allFaces(detector: Detector, image: HTMLImageElement): Face[] {
  const W = image.naturalWidth;
  const H = image.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const found: Face[] = [];
  for (const frac of [1, 0.5, 0.25]) {
    const side = Math.round(Math.min(W, H) * frac);
    const step = Math.max(1, Math.floor(side / 2));
    for (let ty = 0; ty < Math.max(1, H - side + step); ty += step) {
      for (let tx = 0; tx < Math.max(1, W - side + step); tx += step) {
        const x0 = Math.min(tx, W - side);
        const y0 = Math.min(ty, H - side);
        ctx.drawImage(image, x0, y0, side, side, 0, 0, 256, 256);
        const z = 256 / side;
        for (const d of detector.detect(canvas).detections) {
          const b = d.boundingBox;
          const score = d.categories?.[0]?.score ?? 0;
          const [l, r] = d.keypoints ?? [];
          if (!b || !l || !r || score < 0.5) continue;
          found.push({
            x: x0 + b.originX / z,
            y: y0 + b.originY / z,
            w: b.width / z,
            h: b.height / z,
            score,
            eyes: [
              { x: x0 + l.x * side, y: y0 + l.y * side },
              { x: x0 + r.x * side, y: y0 + r.y * side },
            ],
          });
        }
      }
    }
  }
  return distinctFaces(found);
}

/** The wearer in their photo: the biggest clear face (people behind are smaller), else the surest. */
export function wearerFace(faces: Face[]): Face | null {
  const clear = faces.filter((face) => face.score >= 0.75);
  if (clear.length) return clear.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  return [...faces].sort((a, b) => b.score - a.score)[0] ?? null;
}

/**
 * The wearer in the render: the face nearest where theirs was in the photo,
 * since a render keeps the pose and framing. Null when none is close.
 */
export function matchingFace(
  faces: Face[],
  wearer: Face,
  photo: { w: number; h: number },
  render: { w: number; h: number },
): Face | null {
  const cx = (wearer.x + wearer.w / 2) / photo.w;
  const cy = (wearer.y + wearer.h / 2) / photo.h;
  const dist = (f: Face) => ((f.x + f.w / 2) / render.w - cx) ** 2 + ((f.y + f.h / 2) / render.h - cy) ** 2;
  const near = faces.filter((face) => dist(face) < 0.1 ** 2);
  return near.length ? near.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : null;
}

const eyeGap = (f: Face) => Math.hypot(f.eyes[0].x - f.eyes[1].x, f.eyes[0].y - f.eyes[1].y);
const eyeMid = (f: Face) => ({ x: (f.eyes[0].x + f.eyes[1].x) / 2, y: (f.eyes[0].y + f.eyes[1].y) / 2 });

/**
 * Where the original face lands on the render, lined up by the eyes (steadier
 * than the detector's box), or null when the faces don't plausibly match.
 */
export function alignFaces(original: Face, render: Face, renderSize: { w: number; h: number }) {
  const scale = eyeGap(render) / eyeGap(original);
  const boxScale = render.w / original.w;
  const aspect = (render.h / render.w) / (original.h / original.w);
  const faceShare = render.w / renderSize.w;
  if (
    scale < 0.25 || scale > 4 ||
    scale / boxScale < 0.75 || scale / boxScale > 1.33 ||
    aspect < 0.8 || aspect > 1.25 ||
    faceShare < 0.03
  ) {
    return null;
  }
  const to = eyeMid(render);
  const from = eyeMid(original);
  return { scale, dx: to.x - scale * from.x, dy: to.y - scale * from.y };
}

/**
 * Returns the render with the original face blended in, as a JPEG data URL,
 * or null when it can't be done safely (no face found, or faces don't line up).
 */
export async function pasteFace(personSrc: string, renderSrc: string): Promise<string | null> {
  const [detector, person, render] = await Promise.all([getDetector(), load(personSrc), load(renderSrc)]);
  const W = render.naturalWidth;
  const H = render.naturalHeight;
  const from = wearerFace(allFaces(detector, person));
  if (!from) return null;
  const to = matchingFace(allFaces(detector, render), from, { w: person.naturalWidth, h: person.naturalHeight }, { w: W, h: H });
  if (!to) return null;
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
