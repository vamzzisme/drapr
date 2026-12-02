import { AwsClient } from "aws4fetch";

type R2Config = { accessKeyId: string; secretAccessKey: string; endpoint: string };

/** Every stored file lives in Cloudflare R2. */
function r2Config(): R2Config {
  const accountId = process.env["R2_ACCOUNT_ID"];
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  const bucket = process.env["R2_BUCKET_NAME"];
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("File storage is not configured (missing R2_* variables)");
  }
  return {
    accessKeyId,
    secretAccessKey,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
  };
}

function r2Client(r2: R2Config) {
  return new AwsClient({
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
    service: "s3",
    region: "auto",
  });
}

/** Which backing store is active (shown in Settings). */
export function storageBackend(): "r2" {
  return "r2";
}

export function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Unsupported image payload");
  let contentType = match[1]!.toLowerCase();
  // Shopping sites serve product shots as avif/gif/heic or a generic binary
  // type - accept anything image-ish and normalise the rest to JPEG.
  if (!contentType.startsWith("image/")) {
    if (/^(application\/octet-stream|binary\/octet-stream)$/.test(contentType)) {
      contentType = "image/jpeg";
    } else {
      throw new Error("That file isn't an image");
    }
  }
  const binary = atob(match[2]!);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("Image is larger than 8MB");
  return { bytes, contentType };
}

export async function putObject(
  key: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  const r2 = r2Config();
  const res = await r2Client(r2).fetch(`${r2.endpoint}/${key}`, {
    method: "PUT",
    body: bytes as unknown as BodyInit,
    headers: { "content-type": contentType },
  });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
}

/**
 * Signed URLs are cached per object key so repeat reads hand the browser the
 * *same* string. Without this, every refetch minted a fresh signature, React
 * saw a new `src`, and already-decoded images flashed back to their skeleton.
 */
const urlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * R2 signatures are pinned to the start of a 3-hour window and last 6 hours, so
 * every server instance mints the *identical* URL for a key within a window and
 * the browser's HTTP cache keeps hitting. Each URL has at least 3 hours left.
 */
const SIGN_WINDOW_MS = 3 * 60 * 60 * 1000;

export async function signedUrl(key: string, seconds = 60 * 60 * 6): Promise<string> {
  const cached = urlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const windowStart = Math.floor(Date.now() / SIGN_WINDOW_MS) * SIGN_WINDOW_MS;
  const url = await mintSignedUrl(key, seconds, windowStart);
  // Retire the cache entry when the window rolls over, well before the signature lapses.
  urlCache.set(key, { url, expiresAt: windowStart + SIGN_WINDOW_MS });
  if (urlCache.size > 500) {
    for (const [k, value] of urlCache) {
      if (value.expiresAt <= Date.now()) urlCache.delete(k);
    }
  }
  return url;
}

async function mintSignedUrl(key: string, seconds: number, windowStart: number): Promise<string> {
  const r2 = r2Config();
  const signed = await r2Client(r2).sign(`${r2.endpoint}/${key}?X-Amz-Expires=${seconds}`, {
    method: "GET",
    // AWS basic format: 20261002T090000Z
    aws: {
      signQuery: true,
      datetime: new Date(windowStart).toISOString().replace(/[:-]|\.\d{3}/g, ""),
    },
  });
  return signed.url;
}

/**
 * A try-on result with the "DRAPR." mark burned in is stored at
 * `<clean key>.marked.jpg`; the clean render stays beside it for edits,
 * the face swap and the stylist.
 */
export const MARKED = ".marked.jpg";
export const isMarked = (key: string | null | undefined) => Boolean(key?.endsWith(MARKED));
export const cleanKey = <T extends string | null | undefined>(key: T): T =>
  (isMarked(key) ? key!.slice(0, -MARKED.length) : key) as T;

export async function removeObject(key: string): Promise<void> {
  const r2 = r2Config();
  // Deleting a marked result takes its clean copy with it.
  for (const target of isMarked(key) ? [key, cleanKey(key)] : [key]) {
    await r2Client(r2).fetch(`${r2.endpoint}/${target}`, { method: "DELETE" });
    urlCache.delete(target);
  }
}

/** Resolves a stored object key or an external URL into something the browser can render. */
export async function resolveImage(
  key: string | null,
  url: string | null,
): Promise<string | null> {
  if (key) {
    try {
      return await signedUrl(key);
    } catch {
      return url;
    }
  }
  return url;
}

/**
 * A stored image as a data URL, read here on the server. Browsers can't
 * reliably fetch storage links themselves (cross-origin, so it hangs on the
 * bucket's CORS rules), so anything the browser or a model needs goes through this.
 */
export async function storedDataUrl(
  key: string | null,
  url: string | null = null,
): Promise<string | null> {
  const src = await resolveImage(key, url);
  const response = src ? await fetch(src).catch(() => null) : null;
  if (!response?.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = (response.headers.get("content-type") ?? "").split(";")[0]!;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return `data:${type.startsWith("image/") ? type : "image/png"};base64,${btoa(binary)}`;
}
