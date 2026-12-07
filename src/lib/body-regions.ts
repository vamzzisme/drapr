/**
 * Finds the face, a wrist and the feet in a full-body shot, in the browser,
 * with MediaPipe's pose model (same package and CDN as face-paste). Each part
 * is cut from the full-size photo so a watch or a shoe gets real pixels when
 * it is draped, instead of the few it has in the whole-body render.
 */
import type { Region } from "./body-shots";

const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35";
const POSE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export type Box = { x: number; y: number; side: number };
type Mark = { x: number; y: number; visibility?: number };
export type Regions = Record<Region, Box | null> & { feetInFrame: boolean };
type PoseLandmarker = { detect(image: HTMLImageElement): { landmarks?: Mark[][] } };

let posePromise: Promise<PoseLandmarker> | null = null;

function getPose(): Promise<PoseLandmarker> {
  posePromise ??= (async () => {
    const vision = (await import(/* @vite-ignore */ `${MEDIAPIPE}/vision_bundle.mjs`)) as {
      FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
      PoseLandmarker: { createFromOptions(files: unknown, options: unknown): Promise<PoseLandmarker> };
    };
    const files = await vision.FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
    return vision.PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: POSE_MODEL },
      runningMode: "IMAGE",
      numPoses: 1,
    });
  })().catch((error) => {
    posePromise = null;
    throw error;
  });
  return posePromise;
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Couldn't read the body shot"));
    image.src = src;
  });
}

/**
 * Square boxes, in photo pixels, from pose landmarks (normalised 0-1). Pure,
 * so it can be tested. Landmark numbers are MediaPipe's: 0 nose, 7/8 ears,
 * 11/12 shoulders, 13/14 elbows, 15/16 wrists, 19/20 index fingers,
 * 25/26 knees, 27/28 ankles, 29/30 heels, 31/32 toes.
 */
export function regionsFrom(marks: Mark[], width: number, height: number): Regions {
  const at = (i: number) => {
    const m = marks[i];
    if (!m || (m.visibility ?? 1) < 0.5 || m.x < 0 || m.x > 1 || m.y < 0 || m.y > 1) return null;
    return { x: m.x * width, y: m.y * height };
  };
  const dist = (a: { x: number; y: number } | null, b: { x: number; y: number } | null) =>
    a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  const box = (cx: number, cy: number, side: number): Box | null => {
    const s = Math.round(Math.min(side, width, height));
    if (s < 48) return null;
    return {
      x: Math.round(Math.min(Math.max(cx - s / 2, 0), width - s)),
      y: Math.round(Math.min(Math.max(cy - s / 2, 0), height - s)),
      side: s,
    };
  };

  const shoulders = dist(at(11), at(12));
  const nose = at(0);
  // Head, neck and the top of the chest: glasses, earrings, a necklace, a cap.
  const faceSide = Math.max(dist(at(7), at(8)) * 3.2, shoulders * 1.1);
  const face = nose && faceSide ? box(nose.x, nose.y + faceSide * 0.18, faceSide) : null;

  // The left wrist first (where most people wear a watch), else the right.
  const side = at(15) ? 0 : at(16) ? 1 : -1;
  const wristPt = side < 0 ? null : at(15 + side);
  const finger = side < 0 ? null : at(19 + side);
  const forearm = side < 0 ? 0 : dist(wristPt, at(13 + side));
  const wrist = wristPt
    ? box(
        finger ? (wristPt.x + finger.x) / 2 : wristPt.x,
        finger ? (wristPt.y + finger.y) / 2 : wristPt.y,
        Math.max(forearm * 1.2, shoulders * 0.9),
      )
    : null;

  // Feet: both ankles and toes that are in the photo, with room for the hem.
  const feetPts = [27, 28, 29, 30, 31, 32].map(at).filter((p): p is { x: number; y: number } => !!p);
  const feetInFrame = !!(at(31) || at(32)) && !!(at(27) || at(28));
  let feet: Box | null = null;
  if (feetInFrame) {
    const xs = feetPts.map((p) => p.x);
    const ys = feetPts.map((p) => p.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const shin = Math.max(dist(at(25), at(27)), dist(at(26), at(28)));
    const s = Math.max(span * 1.6, shin * 0.9, shoulders * 0.9);
    feet = box((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2 - s * 0.12, s);
  }
  return { face, wrist, feet, feetInFrame };
}

/** The face, wrist and feet boxes of the person in a body shot (a data URL). */
export async function findRegions(src: string): Promise<Regions> {
  const [pose, image] = await Promise.all([getPose(), load(src)]);
  const marks = pose.detect(image).landmarks?.[0];
  if (!marks?.length) return { face: null, wrist: null, feet: null, feetInFrame: false };
  return regionsFrom(marks, image.naturalWidth, image.naturalHeight);
}

/** Cuts one box out of the full-size photo as a JPEG data URL, at most `edge` px square. */
export async function cropRegion(src: string, box: Box, edge = 768): Promise<string> {
  const image = await load(src);
  const out = Math.min(edge, box.side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  canvas.getContext("2d")!.drawImage(image, box.x, box.y, box.side, box.side, 0, 0, out, out);
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Stacks the close-ups top to bottom into one strip (JPEG data URL). */
export async function stackTiles(tiles: string[], edge = 512): Promise<string> {
  const images = await Promise.all(tiles.map(load));
  const gap = 8;
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge * images.length + gap * (images.length - 1);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  images.forEach((image, i) => {
    // Centre-crop each tile to a square.
    const s = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(
      image,
      (image.naturalWidth - s) / 2,
      (image.naturalHeight - s) / 2,
      s,
      s,
      0,
      i * (edge + gap),
      edge,
      edge,
    );
  });
  return canvas.toDataURL("image/jpeg", 0.9);
}
