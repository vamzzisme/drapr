import { createFileRoute } from "@tanstack/react-router";

/** Site palette as hex - satori can't read the oklch() tokens in styles.css. */
const INK = "#0f0d0c";
const PAPER = "#f6f4ee";
const STONE = "#e6e3db";
const MUTED = "#5e5a56";
const LIME = "#bdd700";
const LINE = "#d3cfc7";

const WIDTH = 1200;
const HEIGHT = 630;

/** PNG and JPEG under this size go straight into the card; anything else is re-encoded. */
const PASS_THROUGH_BYTES = 1_500_000;
/** Long edge for re-encoded images - the card never draws anything bigger than 630px. */
const MAX_EDGE = 900;

function sniff(bytes: Uint8Array): "png" | "jpeg" | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

/**
 * Fetches an image as a data URL the card can draw. Satori/resvg only decode
 * PNG and JPEG, but uploads are saved as WebP (image-compress.ts) - so WebP,
 * AVIF and oversized files are decoded with photon and re-encoded as JPEG.
 * Small PNGs pass through untouched, which keeps cut-out garments transparent.
 */
async function inline(src: string | null, log: string[] = []): Promise<string | null> {
  if (!src) {
    log.push("no source");
    return null;
  }
  try {
    log.push(`fetch ${new URL(src).host}${new URL(src).pathname}`);
    const response = await fetch(src);
    log.push(`-> HTTP ${response.status} ${response.headers.get("content-type") ?? "?"}`);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const type = sniff(bytes);
    log.push(`-> ${bytes.byteLength} bytes, sniffed ${type ?? "other (needs re-encode)"}`);
    if (type && bytes.byteLength <= PASS_THROUGH_BYTES) {
      return `data:image/${type};base64,${toBase64(bytes)}`;
    }

    const { PhotonImage, resize, SamplingFilter } = await import("@cf-wasm/photon");
    const image = PhotonImage.new_from_byteslice(bytes);
    try {
      const scale = Math.min(1, MAX_EDGE / Math.max(image.get_width(), image.get_height()));
      if (scale < 1) {
        const smaller = resize(
          image,
          Math.round(image.get_width() * scale),
          Math.round(image.get_height() * scale),
          SamplingFilter.Lanczos3,
        );
        try {
          return `data:image/jpeg;base64,${toBase64(smaller.get_bytes_jpeg(85))}`;
        } finally {
          smaller.free();
        }
      }
      return `data:image/jpeg;base64,${toBase64(image.get_bytes_jpeg(85))}`;
    } finally {
      image.free();
    }
  } catch (error) {
    log.push(`FAILED: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    return null;
  }
}

/** A 4x4 WebP, for checking that photon can decode at all in this runtime. */
const PROBE_WEBP =
  "UklGRjoAAABXRUJQVlA4IC4AAACwAQCdASoEAAQAAUAmJaACdLoABDAAAP7x3I/4DdfFtMv/vYL/3YL/3YL/WwAA";

/** ?debug=1 - explains, as JSON, what each image went through. */
async function diagnose(slug: string): Promise<Response> {
  const report: { runtime: string; photon?: string; look?: string; hero?: unknown; pieces?: unknown } = { runtime: typeof process !== "undefined" ? `node ${process.version}` : "edge" };
  try {
    const { PhotonImage } = await import("@cf-wasm/photon");
    const bytes = Uint8Array.from(atob(PROBE_WEBP), (c) => c.charCodeAt(0));
    const image = PhotonImage.new_from_byteslice(bytes);
    report.photon = `ok - decoded ${image.get_width()}x${image.get_height()} WebP, jpeg ${image.get_bytes_jpeg(85).byteLength} bytes`;
    image.free();
  } catch (error) {
    report.photon = `FAILED: ${error instanceof Error ? `${error.name}: ${error.message}\n${error.stack?.split("\n").slice(0, 4).join("\n")}` : String(error)}`;
  }
  try {
    const { loadSharedLook } = await import("@/lib/share.server");
    const look = await loadSharedLook(slug);
    if (!look) {
      report.look = "no shared look with this slug";
    } else {
      const heroLog: string[] = [];
      const hero = await inline(look.hero, heroLog);
      report.hero = { result: hero ? `data url, ${hero.length} chars` : null, steps: heroLog };
      report.pieces = await Promise.all(
        look.pieces.slice(0, 4).map(async (piece) => {
          const steps: string[] = [];
          const image = await inline(piece.imageSrc, steps);
          return { name: piece.name, result: image ? `data url, ${image.length} chars` : null, steps };
        }),
      );
    }
  } catch (error) {
    report.look = `FAILED: ${error instanceof Error ? error.message : String(error)}`;
  }
  return Response.json(report, { headers: { "cache-control": "no-store" } });
}

function Wordmark() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 14, height: 14, borderRadius: 7, background: LIME }} />
      <div style={{ fontFamily: "Bodoni Moda", fontSize: 30, letterSpacing: 6, color: INK }}>DRAPR</div>
    </div>
  );
}

/** The generic card - for dead links and for any rendering failure. */
function FallbackCard() {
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

function LookCard(props: {
  name: string;
  owner: string | null;
  hero: string | null;
  pieces: Array<{ name: string; image: string | null }>;
}) {
  const thumbs = props.pieces.filter((piece) => piece.image).slice(0, 4);
  return (
    <div style={{ width: WIDTH, height: HEIGHT, display: "flex", background: PAPER, fontFamily: "Outfit" }}>
      {/* Left: the render, or a grid of the pieces when the look was never rendered. */}
      <div style={{ width: 472, height: HEIGHT, display: "flex", flexWrap: "wrap", background: STONE }}>
        {props.hero ? (
          <img src={props.hero} width={472} height={HEIGHT} style={{ objectFit: "cover" }} />
        ) : (
          thumbs.map((piece, index) => (
            <img
              key={index}
              src={piece.image!}
              width={thumbs.length === 1 ? 472 : 236}
              height={thumbs.length <= 2 ? HEIGHT : HEIGHT / 2}
              style={{ objectFit: "cover", background: PAPER }}
            />
          ))
        )}
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          borderLeft: `1px solid ${LINE}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Wordmark />
          <div style={{ fontSize: 20, letterSpacing: 4, color: MUTED }}>SHARED LOOK</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              fontFamily: "Bodoni Moda",
              fontSize: props.name.length > 28 ? 58 : 72,
              lineHeight: 1.02,
              color: INK,
            }}
          >
            {props.name}
          </div>
          {props.owner ? (
            <div style={{ fontSize: 26, color: MUTED }}>{`Styled by ${props.owner}`}</div>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 14 }}>
            {(props.hero ? thumbs : []).map((piece, index) => (
              <img
                key={index}
                src={piece.image!}
                width={92}
                height={118}
                style={{ objectFit: "cover", background: STONE, border: `1px solid ${LINE}` }}
              />
            ))}
          </div>
          <div style={{ fontSize: 22, color: INK }}>
            {`${props.pieces.length} ${props.pieces.length === 1 ? "piece" : "pieces"}`}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The 1200x630 link-preview card for a shared look (og:image). Always answers
 * with a PNG - a dead or broken link gets the generic Drapr card instead.
 */
export const Route = createFileRoute("/api/og/look/$slug")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (new URL(request.url).searchParams.get("debug") === "1") return diagnose(params.slug);
        const { ImageResponse, GoogleFont } = await import("@cf-wasm/og");
        const options = {
          width: WIDTH,
          height: HEIGHT,
          fonts: [
            new GoogleFont("Bodoni Moda", { weight: 500 }),
            new GoogleFont("Outfit", { weight: 400 }),
          ],
          headers: { "cache-control": "public, max-age=3600, s-maxage=86400" },
        };

        try {
          const { loadSharedLook } = await import("@/lib/share.server");
          const look = await loadSharedLook(params.slug);
          if (!look) return ImageResponse.async(<FallbackCard />, options);

          const [hero, ...images] = await Promise.all([
            inline(look.hero),
            ...look.pieces.slice(0, 4).map((piece) => inline(piece.imageSrc)),
          ]);
          return await ImageResponse.async(
            <LookCard
              name={look.name}
              owner={look.owner.name}
              hero={hero}
              pieces={look.pieces.map((piece, index) => ({ name: piece.name, image: images[index] ?? null }))}
            />,
            options,
          );
        } catch {
          return ImageResponse.async(<FallbackCard />, options);
        }
      },
    },
  },
});
