/**
 * Drops EXIF/XMP/IPTC/text metadata (camera, GPS, timestamps) from JPEG, PNG and WebP
 * bytes without re-encoding, so pixels, transparency and colour profiles stay as they are.
 * The browser already strips by redrawing on a canvas; this covers direct server calls.
 * ponytail: other formats (avif/heic/gif) pass through untouched; they only arrive from
 * product-page imports today. Re-encode them with photon if user uploads ever allow them.
 */
export function stripMetadata(bytes: Uint8Array): Uint8Array {
  // Sniffed from the bytes: imported shop images can arrive with a wrong content type.
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return stripJpeg(bytes);
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return stripPng(bytes);
  if (String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF") return stripWebp(bytes);
  return bytes;
}

const bad = () => new Error("Couldn't read that image");

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// APP1 (EXIF, XMP), APP13 (Photoshop/IPTC), COM. APP0 (JFIF) and APP2 (ICC) stay.
const JPEG_DROP = new Set([0xe1, 0xed, 0xfe]);

function stripJpeg(b: Uint8Array): Uint8Array {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw bad();
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw bad();
    while (b[i + 1] === 0xff) i += 1; // fill bytes
    const marker = b[i + 1];
    if (marker === undefined) throw bad();
    if (marker === 0xda || marker === 0xd9) {
      keep.push(b.subarray(i)); // start of scan (or end): the rest is image data
      return concat(keep);
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      keep.push(b.subarray(i, i + 2)); // standalone markers carry no length
      i += 2;
      continue;
    }
    if (i + 4 > b.length) throw bad();
    const end = i + 2 + ((b[i + 2]! << 8) | b[i + 3]!);
    if (end > b.length) throw bad();
    if (!JPEG_DROP.has(marker)) keep.push(b.subarray(i, end));
    i = end;
  }
  throw bad();
}

const PNG_DROP = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);

function stripPng(b: Uint8Array): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (sig.some((v, k) => b[k] !== v)) throw bad();
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const end = i + 12 + view.getUint32(i);
    if (end > b.length) throw bad();
    const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (!PNG_DROP.has(type)) keep.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") return concat(keep);
  }
  throw bad();
}

function stripWebp(b: Uint8Array): Uint8Array {
  const tag = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (b.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WEBP") throw bad();
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const keep: Uint8Array[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const size = view.getUint32(i + 4, true); // a chunk is tag(4), size(4), data
    const end = Math.min(b.length, i + 8 + size + (size & 1)); // chunks pad to even length
    if (i + 8 + size > b.length) throw bad();
    const type = tag(i);
    if (type === "VP8X") {
      const chunk = b.slice(i, end);
      chunk[8] = chunk[8]! & ~0x0c; // clear the EXIF (0x08) and XMP (0x04) flags
      keep.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") {
      keep.push(b.subarray(i, end));
    }
    i = end;
  }
  const body = concat(keep);
  const header = new Uint8Array(12);
  header.set(b.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  return concat([header, body]);
}
