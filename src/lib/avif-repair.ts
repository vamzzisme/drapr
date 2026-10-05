/**
 * AVIF pieces break every try-on engine we call: OpenAI refuses the mimetype
 * outright and the Hugging Face spaces run Pillow, which cannot decode AVIF at
 * all. Browsers can, so we quietly re-encode those stored images to PNG the
 * next time the owner opens their wardrobe.
 */
const repaired = new Set<string>();

export function isUnsupportedImage(src: string | null | undefined): boolean {
  if (!src) return false;
  return /\.(avif|heic|heif)(\?|$)/i.test(src);
}

/** The stored bytes come through the server (a cross-origin fetch of the storage link can fail). */
async function toPngDataUrl(garmentId: string): Promise<string | null> {
  const { readGarmentImage } = await import("./wardrobe.functions");
  const stored = await readGarmentImage({ data: { id: garmentId } });
  const blob = await (await fetch(stored)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL("image/png");
}

/** Returns true when at least one piece was converted, so callers can refetch. */
export async function repairUnsupportedGarments(
  garments: Array<{ id: string; imageSrc: string | null }>,
): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const targets = garments.filter(
    (garment) => isUnsupportedImage(garment.imageSrc) && !repaired.has(garment.id),
  );
  if (targets.length === 0) return false;

  const { replaceGarmentImage } = await import("./wardrobe.functions");
  let changed = false;
  for (const garment of targets) {
    repaired.add(garment.id);
    try {
      const imageDataUrl = await toPngDataUrl(garment.id);
      if (!imageDataUrl) continue;
      await replaceGarmentImage({ data: { id: garment.id, imageDataUrl } });
      changed = true;
    } catch (error) {
      console.error("[drapr] could not re-encode garment image", garment.id, error);
    }
  }
  return changed;
}
