import type { GarmentTags } from "./tagging.server";
import { assertPublicUrl, safeFetch } from "./safe-fetch.server";

const MAX_IMAGE_BYTES = 5_000_000;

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

/** Unescapes the `\u002F`-style JSON escapes shopping apps embed in inline scripts. */
function unescapeJson(value: string): string {
  return value
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/");
}

/** Product-image CDN hosts used by the big shopping apps. */
const CDN_HINTS =
  /(rukminim|flixcart|nykaa|myntassets|assets\.ajio|images\.meesho|m\.media-amazon|images-\w+\.ssl-images-amazon|shopifycdn|cdn\.shopify|scene7|contentstack|zara|hmgoepprod|static\.westside|metrobrands|redcloudcdn)/i;

/**
 * Finds the product shot on pages that never set an og:image — the usual case
 * on Flipkart, Nykaa, Myntra, Ajio and Meesho listings.
 */
function scavengeImage(html: string): string | null {
  const candidates: string[] = [];

  // JSON-LD and inline app state ("image": "…", "imageUrl": "…").
  for (const match of html.matchAll(
    /"(?:image|imageUrl|imageURL|src|url|large|zoom|hiRes)"\s*:\s*"((?:https?:)?\\?\/\\?\/[^"]{20,})"/gi,
  )) {
    candidates.push(unescapeJson(match[1]!));
  }
  // Arrays of bare image strings, e.g. "images":["…","…"].
  for (const match of html.matchAll(/"(https?:[^"\s]{20,}?\.(?:jpe?g|png|webp)[^"\s]*)"/gi)) {
    candidates.push(unescapeJson(match[1]!));
  }
  // Plain <img src> / srcset as a last resort.
  for (const match of html.matchAll(/<img[^>]+(?:data-src|data-original|src)=["']([^"']{20,})["']/gi)) {
    candidates.push(decodeEntities(match[1]!));
  }

  const cleaned = candidates
    .map((value) => (value.startsWith("//") ? `https:${value}` : value))
    .filter((value) => /^https?:\/\//.test(value))
    .filter((value) => !/sprite|logo|icon|favicon|placeholder|banner|flag|rating|\.svg(\?|$)/i.test(value));

  // Prefer known product CDNs, then the largest-looking asset.
  return (
    cleaned.find((value) => CDN_HINTS.test(value)) ??
    cleaned.find((value) => /\/\d{3,4}\/\d{3,4}\//.test(value)) ??
    cleaned[0] ??
    null
  );
}

/** Reads the file signature so CDNs that mislabel content-type still work. */
function sniffImageType(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49) return "image/gif";
  if (b[0] === 0x42 && b[1] === 0x4d) return "image/bmp";
  const ascii = String.fromCharCode(...b.subarray(0, 16));
  if (ascii.startsWith("RIFF") && ascii.includes("WEBP")) return "image/webp";
  if (ascii.includes("ftypavif")) return "image/avif";
  if (ascii.includes("ftypheic") || ascii.includes("ftypmif1")) return "image/heic";
  if (ascii.trimStart().startsWith("<svg") || ascii.includes("<?xml")) return "image/svg+xml";
  return null;
}

async function toDataUrl(response: Response): Promise<string> {
  const header = (response.headers.get("content-type") ?? "").split(";")[0]!.toLowerCase();
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > MAX_IMAGE_BYTES) throw new Error("That product image is too large");
  const sniffed = sniffImageType(buffer);
  const contentType = sniffed ?? (header.startsWith("image/") ? header : null);
  if (!contentType) throw new Error("That link did not point at an image");
  let binary = "";
  for (let i = 0; i < buffer.length; i += 8192) {
    binary += String.fromCharCode(...buffer.subarray(i, i + 8192));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

export type GarmentCommerce = {
  sourceUrl: string;
  retailer: string | null;
  price: number | null;
  currency: string | null;
  size: string | null;
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  "₹": "INR",
  $: "USD",
  "£": "GBP",
  "€": "EUR",
  "¥": "JPY",
};

function parseAmount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;
  // Strip thousand separators, keep the last dot/comma as the decimal mark.
  const normalised = cleaned.replace(/,(?=\d{3}\b)/g, "").replace(",", ".");
  const value = Number.parseFloat(normalised);
  return Number.isFinite(value) && value > 0 && value < 10_000_000 ? value : null;
}

/**
 * Reads price, currency and retailer out of a product page: JSON-LD `offers`
 * first, then the product meta tags, then a visible price as a last resort.
 */
function readCommerce(html: string, url: URL, siteName: string | null): Omit<GarmentCommerce, "sourceUrl"> {
  const price =
    parseAmount(html.match(/"price"\s*:\s*"?([\d.,]+)"?/i)?.[1]) ??
    parseAmount(metaContent(html, "product:price:amount")) ??
    parseAmount(metaContent(html, "og:price:amount")) ??
    parseAmount(html.match(/[₹$£€]\s?([\d][\d.,]{1,10})/)?.[1]);

  const symbol = html.match(/([₹$£€¥])\s?[\d]/)?.[1];
  const currency =
    html.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/)?.[1] ??
    metaContent(html, "product:price:currency") ??
    metaContent(html, "og:price:currency") ??
    (symbol ? (CURRENCY_SYMBOLS[symbol] ?? null) : null);

  const size = metaContent(html, "product:size");

  return {
    retailer: siteName ?? url.hostname.replace(/^www\./, ""),
    price,
    currency: currency ? currency.toUpperCase().slice(0, 3) : price ? "INR" : null,
    size: size ? size.slice(0, 12) : null,
  };
}

/**
 * Reads a product page, pulls its main image and title, then runs the same
 * auto-tagger used for uploads so the piece arrives fully catalogued.
 */
export async function importGarmentFromUrl(rawUrl: string): Promise<{
  imageDataUrl: string;
  sourceUrl: string;
  tags: GarmentTags;
  commerce: GarmentCommerce;
}> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("That does not look like a valid link");
  }
  assertPublicUrl(url);

  const page = await safeFetch(url.toString(), {
    headers: {
      // Shopping apps serve a stripped page (or a 403) to obvious bots, so
      // present as a normal mobile browser.
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  if (!page.ok) throw new Error(`Could not open that page (${page.status})`);
  // Shopping pages are huge; the product data sits well inside this window.
  const html = (await page.text()).slice(0, 2_000_000);

  const imageUrl =
    metaContent(html, "og:image:secure_url") ??
    metaContent(html, "og:image") ??
    metaContent(html, "twitter:image") ??
    metaContent(html, "twitter:image:src") ??
    html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1] ??
    scavengeImage(html) ??
    null;
  if (!imageUrl) {
    throw new Error(
      "No product image found on that page — try the 'Share' link from the app, or save the photo and upload it",
    );
  }

  const title =
    metaContent(html, "og:title") ??
    decodeEntities(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "") ??
    "";
  const brand =
    metaContent(html, "product:brand") ??
    metaContent(html, "og:site_name") ??
    url.hostname.replace(/^www\./, "");

  const resolvedImageUrl = new URL(imageUrl, url);
  // The image URL comes from attacker-controllable page markup, so it gets the
  // same destination checks as the page itself.
  assertPublicUrl(resolvedImageUrl);
  const imageResponse = await safeFetch(resolvedImageUrl.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      // Ask for formats every model provider accepts. AVIF is deliberately
      // excluded: OpenAI rejects it outright, so retailers that content-negotiate
      // (Myntra, Flipkart, Ajio) should hand us JPEG/PNG/WebP instead.
      Accept: "image/jpeg,image/png,image/webp;q=0.9,*/*;q=0.5",
      Referer: url.origin,
    },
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
    commerce: { sourceUrl: url.toString(), ...readCommerce(html, url, metaContent(html, "og:site_name")) },
    tags: {
      ...tags,
      name: tags.name || title.slice(0, 120) || "Imported piece",
      brand: tags.brand ?? brand,
    },
  };
}
