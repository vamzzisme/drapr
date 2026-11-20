/** P19: uploads lose EXIF/GPS on the server, and the image still decodes to the same pixels. */
import { describe, expect, test } from "bun:test";
import { PhotonImage } from "@cf-wasm/photon";

import { stripMetadata } from "../../src/lib/strip-metadata";

const GPS = new TextEncoder().encode("Exif\0\0GPS 17.3850N 78.4867E");
const has = (b: Uint8Array) => Buffer.from(b).includes(Buffer.from("GPS 17.3850N"));
const cat = (...p: Uint8Array[]) => new Uint8Array(Buffer.concat(p));
const be32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const le32 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24]);

function base() {
  // 3x2 opaque image, so every encoder round-trips it.
  const px = new Uint8Array(3 * 2 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 37) % 256));
  return new PhotonImage(px, 3, 2);
}
const pixels = (b: Uint8Array) => PhotonImage.new_from_byteslice(b).get_raw_pixels();

describe("stripMetadata", () => {
  test("JPEG: drops an APP1 EXIF segment, keeps the image", () => {
    const jpeg = base().get_bytes_jpeg(90);
    const app1 = cat(new Uint8Array([0xff, 0xe1, 0, GPS.length + 2]), GPS);
    const withExif = cat(jpeg.subarray(0, 2), app1, jpeg.subarray(2));
    expect(has(withExif)).toBe(true);
    const out = stripMetadata(withExif);
    expect(has(out)).toBe(false);
    expect(pixels(out)).toEqual(pixels(jpeg));
  });

  test("PNG: drops eXIf and tEXt chunks, keeps the image", () => {
    const png = base().get_bytes();
    const chunk = (type: string) =>
      cat(be32(GPS.length), new TextEncoder().encode(type), GPS, new Uint8Array(4));
    const withExif = cat(png.subarray(0, 33), chunk("eXIf"), chunk("tEXt"), png.subarray(33)); // after IHDR
    expect(has(withExif)).toBe(true);
    const out = stripMetadata(withExif);
    expect(has(out)).toBe(false);
    expect(out).toEqual(png);
  });

  test("WebP: drops an EXIF chunk, clears the VP8X flag, fixes the RIFF size", () => {
    const simple = base().get_bytes_webp();
    const bitstream = simple.subarray(12); // the VP8/VP8L chunk
    const vp8x = cat(new TextEncoder().encode("VP8X"), le32(10), new Uint8Array([0x08, 0, 0, 0, 2, 0, 0, 1, 0, 0]));
    const pad = new Uint8Array(GPS.length & 1); // RIFF chunks pad to an even length
    const exif = cat(new TextEncoder().encode("EXIF"), le32(GPS.length), GPS, pad);
    const body = cat(new TextEncoder().encode("WEBP"), vp8x, exif, bitstream);
    const withExif = cat(new TextEncoder().encode("RIFF"), le32(body.length), body);
    const out = stripMetadata(withExif);
    expect(has(out)).toBe(false);
    expect(out[20]! & 0x08).toBe(0);
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
    expect(pixels(out)).toEqual(pixels(simple));
  });

  test("unknown formats pass through; a broken JPEG is refused", () => {
    const gif = new TextEncoder().encode("GIF89a....");
    expect(stripMetadata(gif)).toBe(gif);
    expect(() => stripMetadata(new Uint8Array([0xff, 0xd8, 0x00]))).toThrow("Couldn't read that image");
  });
});
