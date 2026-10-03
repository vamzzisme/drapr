import { createFileRoute, redirect } from "@tanstack/react-router";

/** Stats now live on Home - keep old /stats links working. */
export const Route = createFileRoute("/_authenticated/stats")({
  beforeLoad: () => {
    throw redirect({ to: "/studio", replace: true });
  },
});
