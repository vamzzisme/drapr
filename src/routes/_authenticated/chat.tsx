import { createFileRoute, redirect } from "@tanstack/react-router";

/** The chat is the Stylist now - keep old /chat links (and their ?c=) working. */
export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: (search: Record<string, unknown>): { c?: string | undefined } =>
    typeof search["c"] === "string" ? { c: search["c"] } : {},
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/stylist", search, replace: true });
  },
});
