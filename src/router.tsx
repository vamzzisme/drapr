import { MutationCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// A tab opened before a deploy still points at the old build's files, which are
// gone after the next ship: the page loads with no styles and "didn't load".
// When a code file fails to load, reload once to pick up the new build.
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    const key = "drapr.reloaded-for-deploy";
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    event.preventDefault();
    window.location.reload();
  });
  window.addEventListener("load", () => window.setTimeout(() => sessionStorage.removeItem("drapr.reloaded-for-deploy"), 10_000));
}

export const getRouter = () => {
  // Data is kept fresh by the app's own updates (optimistic edits and
  // invalidations), so there is no need to refetch everything on every page
  // change or when the browser tab regains focus.
  const queryClient: QueryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },
    // Drapes, tagging and the stylist all spend the daily allowance: refresh the header meter after any action.
    mutationCache: new MutationCache({
      onSettled: () => void queryClient.invalidateQueries({ queryKey: ["allowance"] }),
    }),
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
