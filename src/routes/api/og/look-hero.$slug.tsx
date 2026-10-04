import { createFileRoute } from "@tanstack/react-router";

import { Watermarked, loadPhoto } from "@/lib/og-card";

/** Long edge of the served image - enough for the share page's hero on a retina phone. */
const MAX_EDGE = 1200;

/**
 * A shared look's try-on render with the "DRAPR." mark burned in - the same
 * image "Share image" makes in the Fitting Room. The share page shows this,
 * so a saved or screenshotted copy carries the mark too.
 */
export const Route = createFileRoute("/api/og/look-hero/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { loadSharedLook } = await import("@/lib/share.server");
        const look = await loadSharedLook(params.slug).catch(() => null);
        const photo = look?.hero ? await loadPhoto(look.hero, MAX_EDGE).catch(() => null) : null;
        if (!photo) return new Response("Not found", { status: 404 });

        const { ImageResponse, GoogleFont } = await import("@cf-wasm/og");
        const png = await ImageResponse.async(<Watermarked {...photo} />, {
          width: photo.width,
          height: photo.height,
          fonts: [new GoogleFont("Bodoni Moda", { weight: 500 })],
        });

        // satori answers in PNG; a photo is far smaller as JPEG.
        const { PhotonImage } = await import("@cf-wasm/photon");
        const image = PhotonImage.new_from_byteslice(new Uint8Array(await png.arrayBuffer()));
        try {
          return new Response(image.get_bytes_jpeg(88) as unknown as BodyInit, {
            headers: {
              "content-type": "image/jpeg",
              // Same short cache as the preview card, so a revoked share drops out within minutes.
              "cache-control": "public, max-age=300, s-maxage=300",
              "x-robots-tag": "noindex",
            },
          });
        } finally {
          image.free();
        }
      },
    },
  },
});
