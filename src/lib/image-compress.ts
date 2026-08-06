const MAX_EDGE = 1400;
const QUALITY = 0.82;

/**
 * Downscales and re-encodes an image in the browser before upload.
 * Keeps free storage tiers viable and uploads fast.
 */
export async function fileToCompressedDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't an image");
  if (file.size > 25 * 1024 * 1024) throw new Error("That image is too large (25MB max)");

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser blocked image processing");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const supportsWebp = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  return canvas.toDataURL(supportsWebp ? "image/webp" : "image/jpeg", QUALITY);
}
