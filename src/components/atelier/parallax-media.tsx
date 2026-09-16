import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Static media frame. The pointer/scroll parallax motion was removed for now -
 * this keeps the layout wrapper (and its call sites) intact so the effect can
 * be rebuilt later without touching every page.
 */
export function ParallaxMedia({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
  /** Accepted for API compatibility; currently unused. */
  strength?: number;
  /** Accepted for API compatibility; currently unused. */
  scrollStrength?: number;
}) {
  return <div className={cn("overflow-hidden", className)}>{children}</div>;
}
