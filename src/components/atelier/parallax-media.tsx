import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const mouse = { x: 0, y: 0 };
const subscribers = new Set<(x: number, y: number) => void>();
let listening = false;
let hasRealPointer = false;
let virtualFrame = 0;

function handleMove(event: PointerEvent) {
  if (event.pointerType === "mouse") hasRealPointer = true;
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  subscribers.forEach((cb) => cb(mouse.x, mouse.y));
}

function emit(x: number, y: number) {
  mouse.x = x;
  mouse.y = y;
  subscribers.forEach((cb) => cb(x, y));
}

/**
 * Touch / no-mouse fallback: synthesise a "virtual cursor" so frames still
 * drift on phones and tablets.
 * - vertical position follows scroll progress through the document
 * - horizontal position eases along a slow sine of that same progress
 * - device tilt (when available) nudges both axes for a hand-held feel
 */
let tilt = { x: 0, y: 0 };

function updateVirtualCursor() {
  if (hasRealPointer || virtualFrame) return;
  virtualFrame = requestAnimationFrame(() => {
    virtualFrame = 0;
    if (hasRealPointer) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / max));
    const w = window.innerWidth;
    const h = window.innerHeight;
    const x = w * (0.5 + 0.42 * Math.sin(progress * Math.PI * 2) + tilt.x * 0.4);
    const y = h * (0.5 + (progress - 0.5) * 0.9 + tilt.y * 0.4);
    emit(x, y);
  });
}

function handleTouch(event: TouchEvent) {
  const touch = event.touches[0];
  if (!touch) return;
  emit(touch.clientX, touch.clientY);
}

function handleOrientation(event: DeviceOrientationEvent) {
  if (hasRealPointer) return;
  const gamma = event.gamma ?? 0; // left/right tilt, -90..90
  const beta = event.beta ?? 0; // front/back tilt, -180..180
  tilt = {
    x: Math.max(-1, Math.min(1, gamma / 45)),
    y: Math.max(-1, Math.min(1, (beta - 45) / 45)),
  };
  updateVirtualCursor();
}

function subscribe(cb: (x: number, y: number) => void) {
  if (!listening) {
    window.addEventListener("pointermove", handleMove, { passive: true });
    window.addEventListener("touchmove", handleTouch, { passive: true });
    window.addEventListener("touchstart", handleTouch, { passive: true });
    window.addEventListener("scroll", updateVirtualCursor, { passive: true });
    window.addEventListener("deviceorientation", handleOrientation);
    listening = true;
    hasRealPointer = window.matchMedia("(pointer: fine)").matches && false;
    updateVirtualCursor();
  }
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
    if (!subscribers.size) {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("touchmove", handleTouch);
      window.removeEventListener("touchstart", handleTouch);
      window.removeEventListener("scroll", updateVirtualCursor);
      window.removeEventListener("deviceorientation", handleOrientation);
      if (virtualFrame) cancelAnimationFrame(virtualFrame);
      virtualFrame = 0;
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
