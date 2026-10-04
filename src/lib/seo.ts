import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

/** The origin the visitor actually used, so canonical and og:image URLs are absolute on every deploy. */
export const siteOrigin = createIsomorphicFn()
  .server(() => {
    const request = getRequest();
    const url = new URL(request.url);
    const host = request.headers.get("x-forwarded-host") ?? url.host;
    const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
    return `${proto}://${host}`;
  })
  .client(() => window.location.origin);

/** Public pages listed in the sitemap. Signed-in app pages are not indexable. */
export const PUBLIC_PATHS = ["/", "/pricing", "/extension", "/privacy", "/terms", "/auth"] as const;

/**
 * Canonical link, og:url and the default preview image for a public page.
 * Merge into a route's head(): `meta: [...own, ...seo.meta], links: seo.links`.
 */
export function pageSeo(path: string) {
  const origin = siteOrigin();
  const url = `${origin}${path}`;
  const image = `${origin}/api/og/site?v=2`;
  return {
    meta: [
      { property: "og:site_name", content: "Drapr" },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
