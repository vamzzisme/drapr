import { createFileRoute } from "@tanstack/react-router";

import { watermarkedJpeg } from "@/lib/og-card";

/** Long edge of the served image - enough for the share page's hero on a retina phone. */
const MAX_EDGE = 1200;

/**
 * A shared look's try-on render with the "DRAPR." mark burned in. The share
 * page shows this, so a saved or screenshotted copy carries the mark too.
 */
export const Route = createFileRoute("/api/og/look-hero/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { loadSharedLook } = await import("@/lib/share.server");
        const look = await loadSharedLook(params.slug).catch(() => null);
        const jpeg = look?.hero ? await watermarkedJpeg(look.hero, MAX_EDGE, look.heroMarked) : null;
        if (!jpeg) return new Response("Not found", { status: 404 });
        return new Response(jpeg as unknown as BodyInit, {
          headers: {
            "content-type": "image/jpeg",
            // Same short cache as the preview card, so a revoked share drops out within minutes.
            "cache-control": "public, max-age=300, s-maxage=300",
            "x-robots-tag": "noindex",
          },
        });
      },
    },
  },
});
