import { createFileRoute } from "@tanstack/react-router";

import { siteOrigin } from "@/lib/seo";

/**
 * robots.txt: public pages are crawlable, the signed-in app and the API are not.
 * Shared looks stay crawlable on purpose so chat apps can fetch their preview;
 * they carry `noindex` so search engines never list them.
 * Served as a route so the Sitemap line carries the real host.
 */
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () => {
        const body = [
          "User-agent: *",
          "Allow: /",
          "Disallow: /api/",
          "Allow: /api/og/",
          "Disallow: /studio",
          "Disallow: /wardrobe",
          "Disallow: /try-on",
          "Disallow: /looks",
          "Disallow: /stylist",
          "Disallow: /chat",
          "Disallow: /settings",
          "Disallow: /account",
          "Disallow: /feedback",
          "Disallow: /stats",
          "",
          `Sitemap: ${siteOrigin()}/sitemap.xml`,
          "",
        ].join("\n");
        return new Response(body, {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" },
        });
      },
    },
  },
});
