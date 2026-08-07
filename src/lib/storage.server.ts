import { AwsClient } from "aws4fetch";

import { getAdmin } from "./db.server";

const BUCKET = "wardrobe";

function r2Config() {
  const accountId = process.env["R2_ACCOUNT_ID"];
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  const bucket = process.env["R2_BUCKET_NAME"];
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return {
    accessKeyId,
    secretAccessKey,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
  };
}

/** Which backing store is active. Cloudflare R2 wins as soon as its keys exist. */
export function storageBackend(): "r2" | "cloud" {
  return r2Config() ? "r2" : "cloud";
}

export function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Unsupported image payload");
  let contentType = match[1]!.toLowerCase();
  // Shopping sites serve product shots as avif/gif/heic or a generic binary
  // type — accept anything image-ish and normalise the rest to JPEG.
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
  if (r2) {
    const client = new AwsClient({
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
      service: "s3",
      region: "auto",
    });
    const res = await client.fetch(`${r2.endpoint}/${key}`, {
      method: "PUT",
      body: bytes as unknown as BodyInit,
      headers: { "content-type": contentType },
    });
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
    return;
  }

  const { error } = await getAdmin()
    .storage.from(BUCKET)
    .upload(key, bytes, { contentType, upsert: true });
  if (error) throw new Error(error.message);
}

export async function signedUrl(key: string, seconds = 60 * 60 * 6): Promise<string> {
  const r2 = r2Config();
  if (r2) {
    const client = new AwsClient({
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
      service: "s3",
      region: "auto",
    });
    const signed = await client.sign(`${r2.endpoint}/${key}?X-Amz-Expires=${seconds}`, {
      method: "GET",
      aws: { signQuery: true },
    });
    return signed.url;
  }

  const { data, error } = await getAdmin().storage.from(BUCKET).createSignedUrl(key, seconds);
  if (error || !data) throw new Error(error?.message ?? "Could not sign image URL");
  return data.signedUrl;
}

export async function removeObject(key: string): Promise<void> {
  const r2 = r2Config();
  if (r2) {
    const client = new AwsClient({
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
      service: "s3",
      region: "auto",
    });
    await client.fetch(`${r2.endpoint}/${key}`, { method: "DELETE" });
    return;
  }
  await getAdmin().storage.from(BUCKET).remove([key]);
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
