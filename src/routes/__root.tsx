import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { THEME_BOOT_SCRIPT } from "@/lib/preferences";
import { siteOrigin } from "@/lib/seo";
import { TooltipProvider } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { SiteChrome } from "@/components/atelier/site-chrome";
import { BootCurtain } from "@/components/atelier/boot-curtain";
import { RouteLoader } from "@/components/atelier/route-loader";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { startContrastGuard } from "../lib/contrast-guard";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 sm:px-6">
      <div className="max-w-lg">
        <p className="micro text-muted-foreground">Error 404</p>
        <h1 className="display mt-4 text-display-md">Page not found.</h1>
        <p className="copy mt-4 max-w-sm text-muted-foreground">
          This page doesn't exist, or its link has changed.
        </p>
        <Link
          to="/"
          className="micro mt-8 inline-flex border border-foreground px-6 py-3 ink-fill"
        >
          Go to the home page
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 sm:px-6">
      <div className="max-w-lg">
        <p className="micro text-muted-foreground">Something went wrong</p>
        <h1 className="display mt-4 text-display-sm">This page didn't load.</h1>
        <p className="copy mt-4 text-muted-foreground">
          Something on our side failed. Try again, and if it keeps happening, head home and come
          back in a moment.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="micro border border-foreground px-6 py-3 ink-fill"
          >
            Try again
          </button>
          <a
            href="/"
            className="micro border border-border px-6 py-3 transition-colors hover:border-foreground"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // Google Search Console ownership of drapr.vercel.app (Google sign-in brand check).
      { name: "google-site-verification", content: "Yzx4NwUQzmx6nJ2lqMGW8mYA_NBpZnOrzLknROrojvo" },
      { title: "Drapr · AI Virtual Try-On & Digital Wardrobe" },
      {
        name: "description",
        content:
          "Catalogue your clothes, build looks, and see garments on your own photo with free AI try-on.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Drapr" },
      { property: "og:image", content: `${siteOrigin()}/api/og/site?v=2` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: `${siteOrigin()}/api/og/site?v=2` },
      { name: "theme-color", content: "#0d0d0d" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Drapr" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "application-name", content: "Drapr" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      // Self-hosted (see styles.css): preload the two faces every page paints first.
      {
        rel: "preload",
        href: "/fonts/outfit-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/boska-500.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <HeadContent />
        {/* Analytics: self-hosted Umami (cookie-free), counts only drapr.vercel.app, honours Do Not Track */}
        <script defer src="https://vxmz-analytics.vercel.app/script.js" data-website-id="65e86297-d6c8-488f-8899-c71f5f09a36f" data-domains="drapr.vercel.app" data-do-not-track="true" />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  useEffect(() => startContrastGuard(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={150}>
        <SiteChrome>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
        </SiteChrome>
        <Toaster position="top-center" />
        <BootCurtain />
        <RouteLoader />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
