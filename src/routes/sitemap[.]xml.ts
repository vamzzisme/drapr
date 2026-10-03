import { createFileRoute } from "@tanstack/react-router";

import { PUBLIC_PATHS, siteOrigin } from "@/lib/seo";

/** sitemap.xml for the public pages, built for whichever host serves it. */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () => {
        const origin = siteOrigin();
        const urls = PUBLIC_PATHS.map(
          (path) => `  <url><loc>${origin}${path === "/" ? "" : path}</loc></url>`,
        ).join("\n");
        const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
        return new Response(body, {
          headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=86400" },
        });
      },
    },
  },
});
