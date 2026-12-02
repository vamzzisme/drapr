import { createFileRoute } from "@tanstack/react-router";

import { FallbackCard, HEIGHT, WIDTH, cardAsJpeg } from "@/lib/og-card";

/** The default 1200x630 link-preview card (og:image) for every public page. */
export const Route = createFileRoute("/api/og/site")({
  server: {
    handlers: {
      GET: async () => {
        const { ImageResponse, GoogleFont } = await import("@cf-wasm/og");
        return cardAsJpeg(await ImageResponse.async(<FallbackCard />, {
          width: WIDTH,
          height: HEIGHT,
          fonts: [
            new GoogleFont("Bodoni Moda", { weight: 500 }),
            new GoogleFont("Outfit", { weight: 400 }),
          ],
          headers: { "cache-control": "public, max-age=86400, s-maxage=604800" },
        }));
      },
    },
  },
});
