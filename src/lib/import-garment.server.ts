import { garmentCategory } from "./style-rules";
import { cleanBrand } from "./brand";
import type { GarmentTags } from "./tagging.server";
import { assertPublicUrl, safeFetch } from "./safe-fetch.server";
import { extractLink } from "./utils";

const MAX_IMAGE_BYTES = 5_000_000;

const BROWSER_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** What a caller that already parsed the page in a real browser can hand over. */
export type ImportHint = {
  imageUrl?: string | null | undefined;
  title?: string | null | undefined;
  brand?: string | null | undefined;
  price?: number | null | undefined;
  currency?: string | null | undefined;
};

export type ImportedGarment = {
  /** Null when every candidate failed; the caller collects the photo instead. */
  imageDataUrl: string | null;
  imageError: string | null;
  sourceUrl: string;
  tags: GarmentTags;
  commerce: GarmentCommerce;
};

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

/** Pulls every Product node out of the page's JSON-LD, arrays and @graph included. */
function jsonLdImages(html: string): string[] {
  const found: string[] = [];
  const asUrls = (value: unknown): string[] => {
    if (typeof value === "string") return [value];
    if (Array.isArray(value)) return value.flatMap(asUrls);
    if (value && typeof value === "object") {
      const url = (value as { url?: unknown }).url;
      return typeof url === "string" ? [url] : [];
    }
    return [];
  };
  const walk = (node: unknown, depth = 0): void => {
    if (!node || typeof node !== "object" || depth > 6) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1);
      return;
    }
    const record = node as Record<string, unknown>;
    const type = record["@type"];
    const isProduct = Array.isArray(type)
      ? type.some((entry) => typeof entry === "string" && /product/i.test(entry))
      : typeof type === "string" && /product/i.test(type);
    if (isProduct) found.push(...asUrls(record["image"]));
    for (const key of ["@graph", "mainEntity", "itemListElement", "hasVariant"]) {
      if (key in record) walk(record[key], depth + 1);
    }
  };

  for (const block of html.matchAll(
    /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      walk(JSON.parse(decodeEntities(block[1] ?? "")));
    } catch {
      // Retailers ship malformed JSON-LD constantly; the other pools cover it.
    }
  }
  return found;
}

/** Largest entry of a srcset/imagesrcset descriptor list. */
function widestFromSrcset(value: string): string | null {
  let best: { url: string; width: number } | null = null;
  for (const entry of value.split(",")) {
    const [url, descriptor] = entry.trim().split(/\s+/, 2);
    if (!url) continue;
    const width = Number(descriptor?.match(/^(\d+)w$/)?.[1] ?? 0);
    if (!best || width > best.width) best = { url, width };
  }
  return best?.url ?? null;
}

/**
 * Ranked image candidates for pages that never set a usable og:image - the
 * usual case on Flipkart, Nykaa, Myntra, Ajio and Meesho listings.
 *
 * Regex rather than a DOM walk on purpose: extension/content.js does this far
 * better against a live hydrated page, but the server only ever holds an HTML
 * string. Matching it would mean shipping an HTML parser into the Worker, and
 * HTMLRewriter is Workers-only so it would break the Vite dev server.
 */
function collectImageCandidates(html: string): string[] {
  const candidates: string[] = [
    ...jsonLdImages(html),
    metaContent(html, "og:image:secure_url"),
    metaContent(html, "og:image"),
    metaContent(html, "twitter:image"),
    metaContent(html, "twitter:image:src"),
    html.match(/<link[^>]+rel=["']image_src["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? null,
  ].filter((value): value is string => Boolean(value));

  // Inline app state ("image": "…", "imageUrl": "…").
  for (const match of html.matchAll(
    /"(?:image|imageUrl|imageURL|src|url|large|zoom|hiRes)"\s*:\s*"((?:https?:)?\\?\/\\?\/[^"]{20,})"/gi,
  )) {
    candidates.push(unescapeJson(match[1]!));
  }
  // Arrays of bare image strings, e.g. "images":["…","…"].
  for (const match of html.matchAll(
    /"(https?:[^"\s]{20,}?\.(?:jpe?g|png|webp|avif|jfif)(?:[?#][^"\s]*)?)"/gi,
  )) {
    candidates.push(unescapeJson(match[1]!));
  }
  // Myntra and Flipkart serve product shots from URLs with no file extension,
  // so a known CDN host is the only signal those candidates carry.
  for (const match of html.matchAll(/"(https?:\/\/[^"\s]{20,})"/gi)) {
    const value = unescapeJson(match[1]!);
    if (CDN_HINTS.test(value)) candidates.push(value);
  }
  // Zoom/hi-res attributes used by Amazon and most Shopify themes.
  for (const match of html.matchAll(
    /(?:data-zoom-image|data-old-hires|data-large_image)=["']([^"']{20,})["']/gi,
  )) {
    candidates.push(decodeEntities(match[1]!));
  }
  for (const match of html.matchAll(/(?:srcset|data-srcset|imagesrcset)=["']([^"']{20,})["']/gi)) {
    const widest = widestFromSrcset(decodeEntities(match[1]!));
    if (widest) candidates.push(widest);
  }
  for (const match of html.matchAll(/<img[^>]+(?:data-src|data-original|src)=["']([^"']{20,})["']/gi)) {
    candidates.push(decodeEntities(match[1]!));
  }

  const cleaned = candidates
    .map((value) => (value.startsWith("//") ? `https:${value}` : value))
    .filter((value) => /^https?:\/\//.test(value))
    .filter(
      (value) => !/sprite|logo|icon|favicon|placeholder|banner|flag|rating|\.svg(\?|$)/i.test(value),
    );

  // Prefer known product CDNs, then the largest-looking asset.
  const ranked = [
    ...cleaned.filter((value) => CDN_HINTS.test(value)),
    ...cleaned.filter((value) => /\/\d{3,4}\/\d{3,4}\//.test(value)),
    ...cleaned,
  ];
  return Array.from(new Set(ranked)).slice(0, 5);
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

export async function toDataUrl(response: Response): Promise<string> {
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
    retailer: cleanBrand(siteName ?? url.hostname),
    price,
    currency: currency ? currency.toUpperCase().slice(0, 3) : price ? "INR" : null,
    size: size ? size.slice(0, 12) : null,
  };
}

/**
 * Reads a product page, pulls its main image and title, then runs the same
 * auto-tagger used for uploads so the piece arrives fully catalogued.
 */
/** Everything worth keeping when the model never got to see the photo. */
function metadataTags(title: string, brand: string | null): GarmentTags {
  return {
    name: title.slice(0, 120) || "Imported piece",
    brand,
    colour: null,
    category: garmentCategory(title, "tops"),
    season: "all_season",
    occasion: "casual",
    fitFor: "unisex",
    notes: null,
  };
}

/** Shopping pages are huge; the product data sits well inside this window. */
async function readPage(url: URL): Promise<{ html: string; url: URL }> {
  const headers = (ua: string) => ({
    // Shopping apps serve a stripped page (or a 403) to obvious bots, so
    // present as a normal browser.
    "User-Agent": ua,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  });

  let page = await safeFetch(url.toString(), { headers: headers(BROWSER_UA) });
  // Some WAFs wave through a desktop browser after refusing the mobile one.
  if (!page.ok && [403, 406, 503].includes(page.status)) {
    page = await safeFetch(url.toString(), { headers: headers(DESKTOP_UA) });
  }
  if (!page.ok) throw new Error(`Could not open that page (${page.status})`);
  return { html: (await page.text()).slice(0, 2_000_000), url: new URL(page.url || url.toString()) };
}

async function downloadImage(candidate: string, base: URL): Promise<string> {
  const resolved = new URL(candidate, base);
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
    throw new Error("That link did not point at an image");
  }
  // Candidate URLs come from attacker-controllable markup, so they get the same
  // destination checks as the page itself.
  assertPublicUrl(resolved);
  const response = await safeFetch(resolved.toString(), {
    headers: {
      "User-Agent": BROWSER_UA,
      // Ask for formats every model provider accepts. AVIF is deliberately
      // excluded: OpenAI rejects it outright, so retailers that content-negotiate
      // (Myntra, Flipkart, Ajio) should hand us JPEG/PNG/WebP instead.
      Accept: "image/jpeg,image/png,image/webp;q=0.9,*/*;q=0.5",
      Referer: base.origin,
    },
  });
  if (!response.ok) throw new Error("Could not download the product image");
  return toDataUrl(response);
}

export async function importGarmentFromUrl(
  rawUrl: string,
  hint?: ImportHint,
): Promise<ImportedGarment> {
  // Shared text often wraps the link in a message, so take the link out of it.
  const link = extractLink(rawUrl);
  if (!link) throw new Error("No link found in that text");
  let url = new URL(link);
  assertPublicUrl(url);

  // Akamai-fronted shops refuse datacenter IPs outright, so a page we cannot
  // read is normal rather than fatal: the wearer still gets everything we know
  // and supplies the photo themselves.
  let html = "";
  let pageError: string | null = null;
  try {
    const page = await readPage(url);
    html = page.html;
    // Share links are usually short links; relative image paths and the saved
    // link should use the product page they redirect to.
    url = page.url;
  } catch (error) {
    pageError = error instanceof Error ? error.message : "Could not open that page";
  }

  const title =
    hint?.title ??
    metaContent(html, "og:title") ??
    decodeEntities(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "") ??
    "";
  const brand =
    cleanBrand(
      hint?.brand ??
        metaContent(html, "product:brand") ??
        metaContent(html, "og:site_name") ??
        url.hostname,
    ) ?? url.hostname;

  const scraped = readCommerce(html, url, metaContent(html, "og:site_name"));
  const commerce: GarmentCommerce = {
    sourceUrl: url.toString(),
    ...scraped,
    price: hint?.price ?? scraped.price,
    currency: hint?.currency ?? scraped.currency,
  };

  // The hint is page markup someone else parsed, so it is exactly as untrusted
  // as our own scrape and goes through the same destination checks.
  const candidates = [
    ...(hint?.imageUrl ? [hint.imageUrl] : []),
    ...collectImageCandidates(html),
  ];

  // The best few candidates download side by side (each one used to wait for
  // the last to fail); the earliest in page order that worked wins. A dead or
  // hotlink-protected candidate never sinks the whole import.
  let imageDataUrl: string | null = null;
  for (let start = 0; start < candidates.length && !imageDataUrl; start += 4) {
    const settled = await Promise.allSettled(
      candidates.slice(start, start + 4).map((candidate) => downloadImage(candidate, url)),
    );
    const hit = settled.find((result) => result.status === "fulfilled");
    if (hit?.status === "fulfilled") imageDataUrl = hit.value;
  }

  if (!imageDataUrl) {
    return {
      imageDataUrl: null,
      imageError: pageError
        ? `${brand} blocks automated downloads. Paste or upload the photo to finish.`
        : "No product image found on that page. Paste or upload the photo to finish.",
      sourceUrl: url.toString(),
      commerce,
      tags: metadataTags(title, brand),
    };
  }

  const { autoTagGarment } = await import("./tagging.server");
  let tags: GarmentTags;
  try {
    tags = await autoTagGarment(imageDataUrl);
  } catch {
    // Tagging is best-effort - the page metadata is still worth keeping.
    tags = metadataTags(title, brand);
  }

  return {
    imageDataUrl,
    imageError: null,
    sourceUrl: url.toString(),
    commerce,
    tags: {
      ...tags,
      name: tags.name || title.slice(0, 120) || "Imported piece",
      brand: cleanBrand(tags.brand) ?? brand,
    },
  };
}
