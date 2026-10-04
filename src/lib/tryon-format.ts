/** Small browser helpers for try-on results. */

/** Downloads a rendered try-on. Works for both data URLs and signed storage URLs. */
export async function downloadResult(src: string, name: string) {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "try-on";
  const response = await fetch(src);
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = `drapr-${safe}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

/**
 * Shares a render as an image with a "DRAPR." mark in the corner - the native
 * share sheet on phones (Instagram Stories, WhatsApp...), a download elsewhere.
 */
export async function shareResultImage(src: string, name: string) {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "try-on";
  // Fetching first keeps the canvas untainted: a blob URL is same-origin.
  const bitmap = await createImageBitmap(await (await fetch(src)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0);

  const size = Math.round(Math.max(18, canvas.width * 0.05));
  const font = `500 ${size}px "Bodoni Moda", "Times New Roman", serif`;
  await document.fonts.load(font, "DRAPR.").catch(() => undefined);
  ctx.font = font;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = size * 0.4;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  const pad = size * 0.8;
  ctx.fillText("DRAPR.", canvas.width - pad, canvas.height - pad);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't prepare the image");
  const file = new File([blob], `drapr-${safe}.jpg`, { type: "image/jpeg" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name, text: "Styled in Drapr" });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const href = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

/** Prices only exist on link-imported pieces, so this is always optional UI. */
export function formatMoney(value: number, currency: string | null): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency ?? ""} ${Math.round(value)}`.trim();
  }
}
