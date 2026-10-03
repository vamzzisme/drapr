import { useQueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { makeMissingThumbnails } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  // getSession() reads the local session - no network round trip on every page
  // change. Servers still verify the token on each request, so this only gates UI.
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user) throw redirect({ to: "/auth" });
    return { user: data.session.user };
  },
  component: SignedInLayout,
  errorComponent: PageError,
});

/**
 * A signed-in page failed: show it inside the normal header, nav and tab bar,
 * so the rest of the app stays one tap away instead of a blank error screen.
 */
function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "authenticated_route" });
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-16 sm:px-8 sm:py-24">
      <h1 className="display text-display-sm">This page didn't load.</h1>
      <p className="copy mt-4 max-w-md text-muted-foreground">
        Something on our side failed. Try again, or open another part of Drapr in the meantime.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
          className="micro border border-foreground px-6 py-3 ink-fill"
        >
          Try again
        </button>
        <Link
          to="/studio"
          className="micro border border-border px-6 py-3 transition-colors hover:border-foreground"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
}

/** Batches of 20; enough for a large closet in one visit without hammering the server. */
const MAX_BACKFILL_ROUNDS = 10;

function SignedInLayout() {
  const queryClient = useQueryClient();

  // Once per visit: give images uploaded before thumbnails existed a small copy,
  // then refresh the grids so they pick it up. Silent background upkeep.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let made = 0;
      for (let round = 0; round < MAX_BACKFILL_ROUNDS && !cancelled; round += 1) {
        const result = await makeMissingThumbnails().catch(() => null);
        if (!result) break;
        made += result.made;
        if (!result.remaining || result.made === 0) break;
      }
      if (made > 0 && !cancelled) {
        void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
        void queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  return <Outlet />;
}
