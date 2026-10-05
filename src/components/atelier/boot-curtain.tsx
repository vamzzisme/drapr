import { useEffect, useLayoutEffect, useState } from "react";

const MIN_VISIBLE_MS = 400;
/** A slow network shortens the wait instead of holding the screen. */
const CEILING_MS = 2500;
const EXIT_MS = 400;

/**
 * First-paint curtain, once per browser session. Progress is two real
 * signals - webfonts ready and the window `load` event - worth half each,
 * eased so the number glides rather than jumps.
 */
export function BootCurtain() {
  // Rendered during SSR so the curtain is up on the very first paint.
  const [active, setActive] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [target, setTarget] = useState(0);
  const [shown, setShown] = useState(0);

  const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useIso(() => {
    if (window.sessionStorage.getItem("drapr:booted") === "1") setActive(false);
  }, []);

  // Signals: fonts and window load, each half the bar; the ceiling fills the rest.
  useEffect(() => {
    if (!active) return;
    let fonts = false;
    let loaded = false;
    const update = () => setTarget((fonts ? 0.5 : 0) + (loaded ? 0.5 : 0));
    void (document.fonts?.ready ?? Promise.resolve()).then(() => {
      fonts = true;
      update();
    });
    const onLoad = () => {
      loaded = true;
      update();
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    const ceiling = window.setTimeout(() => setTarget(1), CEILING_MS);
    return () => {
      window.removeEventListener("load", onLoad);
      window.clearTimeout(ceiling);
    };
  }, [active]);

  // Ease the number toward the target; lift once it's full and was seen briefly.
  useEffect(() => {
    if (!active || leaving) return;
    const startedAt = performance.now();
    let raf = 0;
    let value = shown;
    const tick = () => {
      value += (target - value) * 0.15;
      if (target - value < 0.002) value = target;
      setShown(value);
      if (value >= 1 && performance.now() - startedAt >= MIN_VISIBLE_MS) {
        setLeaving(true);
        window.setTimeout(() => {
          window.sessionStorage.setItem("drapr:booted", "1");
          setActive(false);
        }, EXIT_MS);
        return;
      }
      // Keep going while easing, or while full but not yet shown long enough.
      if (value < target || value >= 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `shown` is read once as the starting point; re-running on it would restart the ease.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, leaving, target]);

  // Lock scrolling while the curtain is up. Keys stay live, so keyboard and
  // screen-reader users are never trapped. iOS ignores overflow alone, hence touchmove.
  useEffect(() => {
    if (!active) return;
    const block = (event: Event) => event.preventDefault();
    const opts = { capture: true, passive: false } as const;
    window.addEventListener("wheel", block, opts);
    window.addEventListener("touchmove", block, opts);
    return () => {
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
    };
  }, [active]);

  if (!active) return null;

  const pct = Math.round(shown * 100);

  return (
    <div
      id="boot-curtain"
      role="progressbar"
      aria-label="Loading Drapr"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`fixed inset-0 z-[200] flex flex-col justify-between overflow-hidden bg-background px-6 py-8 transition-[opacity,transform] duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-10 sm:py-12 ${
        leaving ? "pointer-events-none -translate-y-2 opacity-0" : "opacity-100"
      }`}
    >
      {/* Locks scrolling even before hydration finishes. */}
      <style>{"html,body{overflow:hidden!important}"}</style>
      <div aria-hidden className="cut-circle absolute -left-40 -top-40 h-[38rem] w-[38rem]" />
      <div aria-hidden className="cut-circle absolute -bottom-52 -right-40 h-[42rem] w-[42rem]" />
      <div aria-hidden className="hero-grain pointer-events-none absolute inset-0" />

      <div className="relative flex items-start justify-between gap-4">
        <span className="wordmark text-display-xs leading-none tracking-tight">
          DRAPR<span className="text-accent">.</span>
        </span>
        <span className="micro text-muted-foreground">
          a <span className="text-foreground">VXMZ</span> product
        </span>
      </div>

      <div className="relative flex flex-1 items-center">
        <div className="flex items-end gap-3">
          <span className="display text-[22vw] leading-[0.78] tracking-tight tabular-nums sm:text-[16vw] lg:text-[13rem]">
            {String(pct).padStart(2, "0")}
          </span>
          <span className="display mb-[2vw] text-display-xs text-muted-foreground sm:mb-[1.2vw]">
            %
          </span>
        </div>
      </div>

      <div className="relative">
        <div className="h-px w-full bg-border">
          <div className="h-px bg-foreground" style={{ width: `${Math.max(2, pct)}%` }} />
        </div>
        <p className="micro mt-4 text-muted-foreground">Your whole wardrobe, one tap away.</p>
      </div>
    </div>
  );
}
