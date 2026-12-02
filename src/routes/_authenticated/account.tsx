import { createFileRoute, redirect } from "@tanstack/react-router";

/** Profile now lives at the top of Settings; old links land there. */
export const Route = createFileRoute("/_authenticated/account")({
  beforeLoad: () => {
    throw redirect({ to: "/settings" });
  },
});
