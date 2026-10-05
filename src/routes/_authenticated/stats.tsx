import { createFileRoute, redirect } from "@tanstack/react-router";

/** The stats page was retired; old /stats links land on Home. */
export const Route = createFileRoute("/_authenticated/stats")({
  beforeLoad: () => {
    throw redirect({ to: "/studio", replace: true });
  },
});
