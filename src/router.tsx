import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // Data is kept fresh by the app's own updates (optimistic edits and
  // invalidations), so there is no need to refetch everything on every page
  // change or when the browser tab regains focus.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Start loading a page's code and data as soon as the pointer or finger
    // lands on its link, so the switch feels instant.
    defaultPreload: "intent",
    defaultPreloadDelay: 50,
    defaultPreloadStaleTime: 0,
    // No View Transitions: they freeze the screen on a snapshot until the next
    // page's code arrives, which felt like a hang on phones. Pages fade in with
    // CSS instead (.page-in in styles.css) and a top bar shows loading.
  });

  return router;
};
