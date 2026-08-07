import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const mouse = { x: 0, y: 0 };
const subscribers = new Set<(x: number, y: number) => void>();
let listening = false;

function handleMove(event: PointerEvent) {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  subscribers.forEach((cb) => cb(mouse.x, mouse.y));
}

function subscribe(cb: (x: number, y: number) => void) {
  if (!listening) {
    window.addEventListener("pointermove", handleMove, { passive: true });
    listening = true;
  }
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
    if (!subscribers.size) {
      window.removeEventListener("pointermove", handleMove);
      listening = false;
    }
  };
}

/**
 * Image container with two layers of motion:
 * - pointer parallax reacts to the cursor anywhere on the page, not just
 *   inside the frame. Each frame shifts away from the cursor relative to its
 *   own centre, so images feel loosely pinned to the viewport.
 * - scroll drift adds a slow vertical offset as the frame crosses the viewport.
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

    const onMove = (mouseX: number, mouseY: number) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const x = (mouseX - cx) / (window.innerWidth / 2);
      const y = (mouseY - cy) / (window.innerHeight / 2);
      el.style.setProperty("--pl-x", `${(-x * strength).toFixed(2)}px`);
      el.style.setProperty("--pl-y", `${(-y * strength).toFixed(2)}px`);
      el.style.setProperty("--pl-scale", "1.1");
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const unsubscribe = subscribe(onMove);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      unsubscribe();
    };
  }, [strength, scrollStrength]);

  return (
    <div ref={ref} className={cn("parallax-media overflow-hidden", className)}>
      {children}
    </div>
  );
}
