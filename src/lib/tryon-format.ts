/** Small browser helpers for try-on results. */

/**
 * Saves a try-on to the device. The bytes come through Drapr's server (the
 * browser can't fetch the storage link cross-origin), then a short-lived
 * object URL hands them to the browser as a file.
 */
export async function downloadResult(jobId: string) {
  const { downloadTryOn } = await import("./wardrobe.functions");
  const { dataUrl, filename } = await downloadTryOn({ data: { id: jobId } });
  const href = URL.createObjectURL(await (await fetch(dataUrl)).blob());
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoking straight after click() cancels the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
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
