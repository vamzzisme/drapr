import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Full-screen circular loader shown while a route transition is resolving,
 * so navigating from the nav or sign-in never leaves the old page on screen.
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
    // Short grace period: instant navigations shouldn't flash a spinner,
    // and the boot curtain owns the very first paint.
    const timer = window.setTimeout(() => {
      if (document.getElementById("boot-curtain")) return;
      setVisible(true);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [pending]);

  // Freeze the page behind the loader so nothing scrolls while it is up.
  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-5 bg-background/95 backdrop-blur-sm"
    >
      <span className="relative flex size-14 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-border" />
        <span className="absolute inset-0 animate-spin rounded-full border border-transparent border-t-foreground" />
      </span>
      <span className="micro text-muted-foreground">Draping the page…</span>
    </div>
  );
}