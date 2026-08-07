import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Image container with two layers of motion:
 * - pointer parallax (the media shifts against the cursor inside the frame)
 * - scroll drift (slow vertical offset as the frame crosses the viewport)
 * The child image is pre-scaled in CSS so neither offset exposes an edge.
 */
export function ParallaxMedia({
  children,
  className,
  strength = 14,
  scrollStrength = 18,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
  scrollStrength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = el.getBoundingClientRect();
        const progress = (rect.top + rect.height / 2) / window.innerHeight - 0.5;
        el.style.setProperty("--pl-scroll", `${(-progress * scrollStrength).toFixed(2)}px`);
      });
    };

    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--pl-x", `${(-x * strength).toFixed(2)}px`);
      el.style.setProperty("--pl-y", `${(-y * strength).toFixed(2)}px`);
      el.style.setProperty("--pl-scale", "1.1");
    };

    const onLeave = () => {
      el.style.setProperty("--pl-x", "0px");
      el.style.setProperty("--pl-y", "0px");
      el.style.setProperty("--pl-scale", "1.06");
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [strength, scrollStrength]);

  return (
    <div ref={ref} className={cn("parallax-media overflow-hidden", className)}>
      {children}
    </div>
  );
}
