/**
 * Shared pieces of the 1200x630 link-preview cards (satori JSX, inline styles
 * only). Used by the shared-look card and the default site card.
 */
/** Site palette as hex - satori can't read the oklch() tokens in styles.css. */
export const INK = "#0f0d0c";
export const PAPER = "#f6f4ee";
export const STONE = "#e6e3db";
export const MUTED = "#5e5a56";
export const LIME = "#bdd700";
export const LINE = "#d3cfc7";

export const WIDTH = 1200;
export const HEIGHT = 630;

export function Wordmark() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 14, height: 14, borderRadius: 7, background: LIME }} />
      <div style={{ fontFamily: "Bodoni Moda", fontSize: 30, letterSpacing: 6, color: INK }}>DRAPR</div>
    </div>
  );
}

/** The generic card - for dead links and for any rendering failure. */
export function FallbackCard() {
  return (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: PAPER,
        fontFamily: "Outfit",
      }}
    >
      <Wordmark />
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontFamily: "Bodoni Moda", fontSize: 76, lineHeight: 1, color: INK }}>
          Every piece you own, ready to drape.
        </div>
        <div style={{ fontSize: 28, color: MUTED }}>Your digital wardrobe and AI stylist.</div>
      </div>
    </div>
  );
}


/**
 * A try-on render with the "DRAPR." mark in its bottom-right corner - the same
 * mark, size and placement as "Share image" (shareResultImage in tryon-format.ts),
 * measured against the box it is drawn in so a cropped panel never cuts it off.
 */
export function Watermarked(props: { src: string; width: number; height: number }) {
  const size = Math.round(Math.max(18, props.width * 0.05));
  const pad = Math.round(size * 0.8);
  return (
    <div style={{ width: props.width, height: props.height, display: "flex", position: "relative" }}>
      <img src={props.src} width={props.width} height={props.height} style={{ objectFit: "cover" }} />
      <div
        style={{
          position: "absolute",
          right: pad,
          bottom: pad,
          fontFamily: "Bodoni Moda",
          fontSize: size,
          lineHeight: 1,
          color: "rgba(255, 255, 255, 0.92)",
          textShadow: `0 0 ${Math.round(size * 0.4)}px rgba(0, 0, 0, 0.45)`,
        }}
      >
        DRAPR.
      </div>
    </div>
  );
}

/**
 * Fetches a photo and re-encodes it as a JPEG data URL with its size, scaled to
 * `maxEdge` - satori needs explicit dimensions and can't decode the WebP uploads.
 */
export async function loadPhoto(
  src: string,
  maxEdge: number,
): Promise<{ src: string; width: number; height: number } | null> {
  const response = await fetch(src).catch(() => null);
  if (!response?.ok) return null;
  const { PhotonImage, resize, SamplingFilter } = await import("@cf-wasm/photon");
  const image = PhotonImage.new_from_byteslice(new Uint8Array(await response.arrayBuffer()));
  const scale = Math.min(1, maxEdge / Math.max(image.get_width(), image.get_height()));
  const out =
    scale < 1
      ? resize(
          image,
          Math.round(image.get_width() * scale),
          Math.round(image.get_height() * scale),
          SamplingFilter.Lanczos3,
        )
      : image;
  try {
    const bytes = out.get_bytes_jpeg(88);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return {
      src: `data:image/jpeg;base64,${btoa(binary)}`,
      width: out.get_width(),
      height: out.get_height(),
    };
  } finally {
    if (out !== image) out.free();
    image.free();
  }
}
