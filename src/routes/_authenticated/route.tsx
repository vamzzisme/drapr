import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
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
});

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
