/**
 * Tiny perceptual fingerprint (dHash) used to spot the same garment photo
 * being added twice, even when it was re-compressed or resized on the way in.
 */

const SIDE = 9; // 9x8 grid of comparisons -> 64 bits

const cache = new Map<string, string | null>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (!src.startsWith("data:")) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read that image"));
    image.src = src;
  });
}

/** Returns a 16-char hex fingerprint, or null when the image cannot be read. */
export async function fingerprint(src: string): Promise<string | null> {
  const cached = cache.get(src);
  if (cached !== undefined) return cached;

  let result: string | null = null;
  try {
    const image = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE - 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("no canvas");
    context.drawImage(image, 0, 0, SIDE, SIDE - 1);
    const { data } = context.getImageData(0, 0, SIDE, SIDE - 1);

    let bits = "";
    for (let y = 0; y < SIDE - 1; y += 1) {
      for (let x = 0; x < SIDE - 1; x += 1) {
        const left = (y * SIDE + x) * 4;
        const right = (y * SIDE + x + 1) * 4;
        const lum = (i: number) =>
          0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
        bits += lum(left) > lum(right) ? "1" : "0";
      }
    }
    result = (BigInt(`0b${bits}`)).toString(16).padStart(16, "0");
  } catch {
    result = null;
  }

  cache.set(src, result);
  return result;
}

/** Number of differing bits between two fingerprints. */
export function distance(a: string, b: string): number {
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let count = 0;
  while (diff) {
    count += Number(diff & 1n);
    diff >>= 1n;
  }
  return count;
}

/** Under this many differing bits the two photos are the same piece. */
export const DUPLICATE_THRESHOLD = 6;
