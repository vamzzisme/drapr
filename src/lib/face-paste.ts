/**
 * Puts the wearer's real face back onto a Drapr Free render.
 *
 * FLUX.2 [klein] only sees a small copy of the photo, so it redraws the face
 * and the likeness drifts. Here, in the browser, the wearer's face is found in both
 * images, 478 landmarks are read off each, and the original is scaled, turned
 * and moved so eyes, nose and mouth sit on the render's, then blended inside
 * the render's face outline with its skin tone matched. Hair, neck and clothes
 * stay the render's. Free, and the photo never leaves the device for this step.
 */

const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

const LANDMARK_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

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

type Landmarker = {
  detect(image: HTMLCanvasElement): { faceLandmarks?: Array<Array<{ x: number; y: number }>> };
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

/** Landmarks used to line the faces up: eye corners, nose, mouth, chin, brow. */
const FIT = [33, 133, 362, 263, 61, 291, 1, 168, 13, 14, 152, 10];
/** The face outline, forehead round to chin. */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

/**
 * The best scale + rotation + shift taking `from` points onto `to` (least
 * squares), as a canvas transform, with how far off the points still land.
 */
export function fitFaces(from: Pt[], to: Pt[]) {
  const n = from.length;
  const mean = (ps: Pt[]) => ({ x: ps.reduce((t, p) => t + p.x, 0) / n, y: ps.reduce((t, p) => t + p.y, 0) / n });
  const ms = mean(from);
  const md = mean(to);
  // In complex numbers the transform is one multiplier k = scale * e^(i angle).
  let re = 0;
  let im = 0;
  let norm = 0;
  for (let i = 0; i < n; i += 1) {
    const ax = from[i]!.x - ms.x;
    const ay = from[i]!.y - ms.y;
    const bx = to[i]!.x - md.x;
    const by = to[i]!.y - md.y;
    re += ax * bx + ay * by;
    im += ax * by - ay * bx;
    norm += ax * ax + ay * ay;
  }
  const a = re / norm;
  const b = im / norm;
  const tx = md.x - (a * ms.x - b * ms.y);
  const ty = md.y - (b * ms.x + a * ms.y);
  let error = 0;
  for (let i = 0; i < n; i += 1) {
    const p = from[i]!;
    error += Math.hypot(a * p.x - b * p.y + tx - to[i]!.x, b * p.x + a * p.y + ty - to[i]!.y);
  }
  return { a, b, tx, ty, scale: Math.hypot(a, b), degrees: (Math.atan2(b, a) * 180) / Math.PI, error: error / n };
}

let landmarkerPromise: Promise<Landmarker> | null = null;

function getLandmarker(): Promise<Landmarker> {
  landmarkerPromise ??= (async () => {
    const vision = (await import(/* @vite-ignore */ `${MEDIAPIPE}/vision_bundle.mjs`)) as {
      FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
      FaceLandmarker: { createFromOptions(files: unknown, options: unknown): Promise<Landmarker> };
    };
    const files = await vision.FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
    return vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: LANDMARK_MODEL },
      runningMode: "IMAGE",
      numFaces: 1,
    });
  })().catch((error) => {
    landmarkerPromise = null;
    throw error;
  });
  return landmarkerPromise;
}

/**
 * The 478 face landmarks of the face in `box`, in image pixels. The landmarker
 * wants a selfie, so it gets a square crop about twice the face's size.
 */
function landmarksOf(landmarker: Landmarker, image: HTMLImageElement, box: Box): Pt[] | null {
  const side = Math.round(Math.max(box.w, box.h) * 2.2);
  const x0 = box.x + box.w / 2 - side / 2;
  const y0 = box.y + box.h / 2 - side / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  canvas.getContext("2d")!.drawImage(image, x0, y0, side, side, 0, 0, 512, 512);
  const points = landmarker.detect(canvas).faceLandmarks?.[0];
  return points?.length ? points.map((p) => ({ x: x0 + p.x * side, y: y0 + p.y * side })) : null;
}

/** Starts loading both face models, so a later pasteFace doesn't wait on the download. */
export function warmFacePaste(): Promise<unknown> {
  return Promise.all([getDetector(), getLandmarker()]);
}

/**
 * Returns the render with the original face blended in, as a JPEG data URL,
 * or null when it can't be done safely (no face found, or faces don't line up).
 */
export async function pasteFace(
  personSrc: string,
  renderSrc: string,
  { keepEyes = false }: { keepEyes?: boolean } = {},
): Promise<string | null> {
  const [detector, landmarker, person, render] = await Promise.all([
    getDetector(),
    getLandmarker(),
    load(personSrc),
    load(renderSrc),
  ]);
  const W = render.naturalWidth;
  const H = render.naturalHeight;
  const from = wearerFace(allFaces(detector, person));
  if (!from) return null;
  const to = matchingFace(allFaces(detector, render), from, { w: person.naturalWidth, h: person.naturalHeight }, { w: W, h: H });
  if (!to) return null;
  const src = landmarksOf(landmarker, person, from);
  const dst = landmarksOf(landmarker, render, to);
  if (!src || !dst) return null;

  // Lined up on eyes, nose, mouth, chin and brow, turned to the render's head tilt.
  const fit = fitFaces(FIT.map((i) => src[i]!), FIT.map((i) => dst[i]!));
  const eyeSpan = Math.hypot(dst[33]!.x - dst[263]!.x, dst[33]!.y - dst[263]!.y);
  if (fit.scale < 0.25 || fit.scale > 4 || Math.abs(fit.degrees) > 35 || fit.error > eyeSpan * 0.1) return null;

  const face = document.createElement("canvas");
  face.width = W;
  face.height = H;
  const fctx = face.getContext("2d")!;
  fctx.setTransform(fit.a, fit.b, -fit.b, fit.a, fit.tx, fit.ty);
  fctx.drawImage(person, 0, 0);
  fctx.setTransform(1, 0, 0, 1, 0, 0);

  // The render's own face outline, pulled in a touch, with a soft edge: hair,
  // ears, neck and background all stay the render's.
  const oval = OVAL.map((i) => dst[i]!);
  const cx = oval.reduce((t, p) => t + p.x, 0) / oval.length;
  const cy = oval.reduce((t, p) => t + p.y, 0) / oval.length;
  const shape = document.createElement("canvas");
  shape.width = W;
  shape.height = H;
  const sctx = shape.getContext("2d")!;
  sctx.fillStyle = "#fff";
  sctx.beginPath();
  oval.forEach((p, i) => {
    const x = cx + (p.x - cx) * 0.94;
    const y = cy + (p.y - cy) * 0.94;
    if (i) sctx.lineTo(x, y);
    else sctx.moveTo(x, y);
  });
  sctx.closePath();
  sctx.fill();
  // Glasses on: the band from the brows to below the eyes stays the render's,
  // so its frames and lenses aren't painted over. Nose, mouth and jaw are still yours.
  // ponytail: a fixed band sized from the eye span; a lens mask if big frames still clip.
  if (keepEyes) {
    const l = dst[33]!;
    const r = dst[263]!;
    sctx.save();
    sctx.translate((l.x + r.x) / 2, (l.y + r.y) / 2);
    sctx.rotate(Math.atan2(r.y - l.y, r.x - l.x));
    sctx.globalCompositeOperation = "destination-out";
    sctx.fillRect(-eyeSpan * 1.5, -eyeSpan * 0.45, eyeSpan * 3, eyeSpan * 0.95);
    sctx.restore();
  }

  // Skin tone: nudge the pasted face's average colour toward the render's light.
  const box = {
    x: Math.max(0, Math.floor(cx - eyeSpan)),
    y: Math.max(0, Math.floor(cy - eyeSpan)),
  };
  const bw = Math.min(W - box.x, Math.ceil(eyeSpan * 2));
  const bh = Math.min(H - box.y, Math.ceil(eyeSpan * 2));
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d", { willReadFrequently: true })!;
  octx.drawImage(render, 0, 0);
  if (bw > 0 && bh > 0) {
    const inside = sctx.getImageData(box.x, box.y, bw, bh).data;
    const base = octx.getImageData(box.x, box.y, bw, bh).data;
    const mine = fctx.getImageData(box.x, box.y, bw, bh).data;
    const sum = [0, 0, 0, 0, 0, 0];
    let count = 0;
    for (let i = 0; i < inside.length; i += 4) {
      if (inside[i + 3]! < 255 || mine[i + 3]! < 255) continue;
      for (let c = 0; c < 3; c += 1) {
        sum[c]! += base[i + c]!;
        sum[c + 3]! += mine[i + c]!;
      }
      count += 1;
    }
    if (count) {
      const shift = [0, 1, 2].map((c) => ((sum[c]! - sum[c + 3]!) / count) * 0.8);
      const all = fctx.getImageData(0, 0, W, H);
      for (let i = 0; i < all.data.length; i += 4) {
        for (let c = 0; c < 3; c += 1) all.data[i + c] = all.data[i + c]! + shift[c]!;
      }
      fctx.putImageData(all, 0, 0);
    }
  }

  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  const mctx = mask.getContext("2d")!;
  mctx.filter = `blur(${Math.max(2, eyeSpan * 0.08)}px)`;
  mctx.drawImage(shape, 0, 0);

  fctx.globalCompositeOperation = "destination-in";
  fctx.drawImage(mask, 0, 0);
  octx.drawImage(face, 0, 0);
  return out.toDataURL("image/jpeg", 0.92);
}
