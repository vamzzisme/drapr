import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Stage = { key: string; label: string; weight: number };

const STAGES: Stage[] = [
  { key: "shell", label: "Hanging the rail", weight: 0.18 },
  { key: "fonts", label: "Setting the type", weight: 0.3 },
  { key: "media", label: "Pressing the imagery", weight: 0.32 },
  { key: "load", label: "Final fitting", weight: 0.2 },
];

const MIN_VISIBLE_MS = 900;

/**
 * First-paint curtain. Progress is derived from real browser signals —
 * hydration, webfont readiness, decoded imagery and the window load event —
 * so the counter reflects work actually happening behind it.
 */
export function BootCurtain() {
  // Rendered during SSR so the curtain is up on the very first paint —
  // no flash of un-styled, half-loaded page behind it.
  const [mounted, setMounted] = useState(true);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const targetRef = useRef(0);
  const shownRef = useRef(0);

  const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useIso(() => {
    if (window.sessionStorage.getItem("drapr:booted") === "1") {
      setMounted(false);
      setDone(true);
    }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const startedAt = performance.now();
    let raf = 0;
    let cancelled = false;

    const complete: Record<string, boolean> = {};
    const mediaState = { total: 0, loaded: 0 };

    const recompute = () => {
      let value = 0;
      for (const stage of STAGES) {
        if (stage.key === "media") {
          const ratio = complete["media"]
            ? 1
            : mediaState.total === 0
              ? 0
              : mediaState.loaded / mediaState.total;
          value += stage.weight * ratio;
          continue;
        }
        if (complete[stage.key]) value += stage.weight;
      }
      targetRef.current = Math.max(targetRef.current, value);
      const next = STAGES.findIndex((s) => !complete[s.key]);
      setStageIndex(next === -1 ? STAGES.length - 1 : next);
    };

    const mark = (key: string) => {
      complete[key] = true;
      recompute();
    };

    // Shell: React has hydrated by the time this effect runs.
    mark("shell");

    // Fonts
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => !cancelled && mark("fonts"));
    } else {
      mark("fonts");
    }

    // Imagery currently in the document
    const watchMedia = () => {
      const images = Array.from(document.images).filter((img) => img.src);
      mediaState.total = images.length;
      mediaState.loaded = images.filter((img) => img.complete).length;
      if (images.length === 0) {
        mark("media");
        return;
      }
      for (const img of images) {
        if (img.complete) continue;
        const settle = () => {
          mediaState.loaded += 1;
          if (mediaState.loaded >= mediaState.total) mark("media");
          else recompute();
        };
        img.addEventListener("load", settle, { once: true });
        img.addEventListener("error", settle, { once: true });
      }
      if (mediaState.loaded >= mediaState.total) mark("media");
      else recompute();
    };
    const mediaTimer = window.setTimeout(watchMedia, 60);
    // Never hold the curtain hostage to a slow remote image.
    const mediaCeiling = window.setTimeout(() => mark("media"), 6000);

    // Window load
    if (document.readyState === "complete") {
      mark("load");
    } else {
      window.addEventListener("load", () => !cancelled && mark("load"), { once: true });
    }
    const loadCeiling = window.setTimeout(() => mark("load"), 8000);

    const tick = () => {
      const target = targetRef.current;
      shownRef.current += (target - shownRef.current) * 0.12;
      if (target - shownRef.current < 0.002) shownRef.current = target;
      setProgress(shownRef.current);

      const elapsed = performance.now() - startedAt;
      if (shownRef.current >= 0.999 && elapsed >= MIN_VISIBLE_MS) {
        setProgress(1);
        setLeaving(true);
        window.setTimeout(() => {
          if (cancelled) return;
          window.sessionStorage.setItem("drapr:booted", "1");
          setDone(true);
        }, 720);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(mediaTimer);
      window.clearTimeout(mediaCeiling);
      window.clearTimeout(loadCeiling);
    };
  }, [mounted]);

  const active = mounted && !done;

  // Lock every interaction while the curtain is up.
  useEffect(() => {
    if (!active) return;
    const { body, documentElement } = document;
    const prevBody = body.style.overflow;
    const prevHtml = documentElement.style.overflow;
    body.style.overflow = "hidden";
    documentElement.style.overflow = "hidden";
    const block = (event: Event) => {
      if (event.target instanceof Node && document.getElementById("boot-curtain")?.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const opts = { capture: true, passive: false } as const;
    window.addEventListener("wheel", block, opts);
    window.addEventListener("touchmove", block, opts);
    window.addEventListener("keydown", block, { capture: true });
    return () => {
      body.style.overflow = prevBody;
      documentElement.style.overflow = prevHtml;
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
      window.removeEventListener("keydown", block, { capture: true });
    };
  }, [active]);

  if (!active) return null;

  const pct = Math.round(progress * 100);
  const stage = STAGES[stageIndex] ?? STAGES[STAGES.length - 1]!;

  return (
    <div
      id="boot-curtain"
      role="progressbar"
      aria-label="Loading Drapr"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`fixed inset-0 z-[200] flex flex-col justify-between overflow-hidden bg-background px-6 py-8 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-10 sm:py-12 ${
        leaving ? "pointer-events-none -translate-y-2 opacity-0" : "opacity-100"
      }`}
    >
      {/* Locks scrolling even before hydration finishes. */}
      <style>{"html,body{overflow:hidden!important}"}</style>
      <div aria-hidden className="cut-circle absolute -left-40 -top-40 h-[38rem] w-[38rem]" />
      <div aria-hidden className="cut-circle absolute -bottom-52 -right-40 h-[42rem] w-[42rem]" />
      <div aria-hidden className="hero-grain pointer-events-none absolute inset-0" />

      <div className="relative flex items-start justify-between gap-4">
        <span className="display text-display-xs leading-none tracking-tight">Drapr</span>
        <span className="micro text-muted-foreground">Digital wardrobe</span>
      </div>

      <div className="relative flex flex-1 items-center">
        <div className="w-full">
          <p className="micro text-muted-foreground">{stage.label}</p>
          <div className="mt-3 flex items-end gap-3">
            <span
              className="display text-[22vw] leading-[0.78] tracking-tight tabular-nums sm:text-[16vw] lg:text-[13rem]"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {String(pct).padStart(2, "0")}
            </span>
            <span className="display mb-[2vw] text-display-xs text-muted-foreground sm:mb-[1.2vw]">
              %
            </span>
          </div>
        </div>
      </div>

      <div className="relative">
        <div className="h-px w-full bg-border">
          <div
            className="h-px bg-foreground transition-none"
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {STAGES.map((s, i) => (
              <li
                key={s.key}
                className={`micro transition-colors duration-300 ${
                  i < stageIndex
                    ? "text-foreground"
                    : i === stageIndex
                      ? "text-foreground"
                      : "text-muted-foreground/50"
                }`}
              >
                {i < stageIndex ? "— " : ""}
                {s.label}
              </li>
            ))}
          </ul>
          <p className="micro text-muted-foreground">Dress the pixel. Spare the closet.</p>
        </div>
      </div>
    </div>
  );
}
