import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * A thin bar across the top while a page's code or data is on its way. It no
 * longer covers the page: the old full-screen blur was heavy on phones and
 * made every slow tap feel like a freeze.
 */
export function RouteLoader() {
  const pending = useRouterState({
    select: (state) => state.status === "pending" || state.isLoading,
  });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pending) {
      setVisible(false);
      return;
    }
    // Short grace period: instant navigations shouldn't flash a spinner.
    const timer = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(timer);
  }, [pending]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Loading page"
      className="pointer-events-none fixed inset-x-0 top-0 z-[150] h-0.5 overflow-hidden bg-foreground/10"
    >
      <span className="route-bar block h-full w-2/5 rounded-full bg-foreground" />
    </div>
  );
}
