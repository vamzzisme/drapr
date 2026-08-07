import type { GarmentTags } from "./tagging.server";

const MAX_IMAGE_BYTES = 5_000_000;
const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/i;

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function metaContent(html: string, key: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeEntities(match[1]);
  }
  return null;
}

async function toDataUrl(response: Response): Promise<string> {
  const contentType = (response.headers.get("content-type") ?? "image/jpeg").split(";")[0]!;
  if (!contentType.startsWith("image/")) throw new Error("That link did not point at an image");
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > MAX_IMAGE_BYTES) throw new Error("That product image is too large");
  let binary = "";
  for (let i = 0; i < buffer.length; i += 8192) {
    binary += String.fromCharCode(...buffer.subarray(i, i + 8192));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

/**
 * Reads a product page, pulls its main image and title, then runs the same
 * auto-tagger used for uploads so the piece arrives fully catalogued.
 */
export async function importGarmentFromUrl(rawUrl: string): Promise<{
  imageDataUrl: string;
  sourceUrl: string;
  tags: GarmentTags;
}> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("That does not look like a valid link");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https links are supported");
  }
  if (BLOCKED_HOSTS.test(url.hostname)) throw new Error("That link is not reachable");

  const page = await fetch(url.toString(), {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; DraprBot/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!page.ok) throw new Error(`Could not open that page (${page.status})`);
  const html = (await page.text()).slice(0, 600_000);

  const imageUrl =
    metaContent(html, "og:image:secure_url") ??
    metaContent(html, "og:image") ??
    metaContent(html, "twitter:image") ??
    html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1] ??
    null;
  if (!imageUrl) throw new Error("No product image found on that page");

  const title =
    metaContent(html, "og:title") ??
    decodeEntities(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "") ??
    "";
  const brand =
    metaContent(html, "product:brand") ??
    metaContent(html, "og:site_name") ??
    url.hostname.replace(/^www\./, "");

  const imageResponse = await fetch(new URL(imageUrl, url).toString(), {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DraprBot/1.0)", Referer: url.origin },
  });
  if (!imageResponse.ok) throw new Error("Could not download the product image");
  const imageDataUrl = await toDataUrl(imageResponse);

  const { autoTagGarment } = await import("./tagging.server");
  let tags: GarmentTags;
  try {
    tags = await autoTagGarment(imageDataUrl);
  } catch {
    // Tagging is best-effort — the page metadata is still worth keeping.
    tags = {
      name: title.slice(0, 120) || "Imported piece",
      brand,
      colour: null,
      category: "tops",
      season: "all_season",
      occasion: "casual",
      notes: null,
    };
  }

  return {
    imageDataUrl,
    sourceUrl: url.toString(),
    tags: {
      ...tags,
      name: tags.name || title.slice(0, 120) || "Imported piece",
      brand: tags.brand ?? brand,
    },
  };
}
