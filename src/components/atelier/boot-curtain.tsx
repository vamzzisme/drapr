import { useIsFetching } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Stage = { key: string; label: string; weight: number };

const STAGES: Stage[] = [
  { key: "shell", label: "Loading app", weight: 0.15 },
  { key: "fonts", label: "Loading fonts", weight: 0.22 },
  { key: "data", label: "Loading your closet", weight: 0.2 },
  { key: "media", label: "Loading images", weight: 0.28 },
  { key: "load", label: "Almost ready", weight: 0.15 },
];

const MIN_VISIBLE_MS = 400;
/** Upper bounds per stage: a slow network shortens the wait instead of holding the screen. */
const DATA_CEILING_MS = 3000;
const MEDIA_CEILING_MS = 2500;
const LOAD_CEILING_MS = 3500;
const EXIT_MS = 400;

/**
 * First-paint curtain. Progress is derived from real browser signals -
 * hydration, webfont readiness, decoded imagery and the window load event -
 * so the counter reflects work actually happening behind it.
 */
export function BootCurtain() {
  // Rendered during SSR so the curtain is up on the very first paint -
  // no flash of un-styled, half-loaded page behind it.
  const [mounted, setMounted] = useState(true);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const targetRef = useRef(0);
  const shownRef = useRef(0);

  // Real work happening behind the curtain: route resolution + query traffic.
  const fetching = useIsFetching();
  const routeLoading = useRouterState({
    select: (state) => state.status === "pending" || state.isLoading,
  });
  const dataBusyRef = useRef(true);
  dataBusyRef.current = fetching > 0 || routeLoading;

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

    // Route data: hold until the router has resolved and every in-flight query
    // has settled, so the page behind the curtain is genuinely ready.
    let dataIdleTicks = 0;
    const dataPoll = window.setInterval(() => {
      if (complete["data"]) return;
      if (dataBusyRef.current) {
        dataIdleTicks = 0;
        return;
      }
      // Require a couple of consecutive idle samples so a gap between two
      // dependent queries doesn't read as "done".
      dataIdleTicks += 1;
      if (dataIdleTicks >= 3) mark("data");
    }, 120);
    const dataCeiling = window.setTimeout(() => mark("data"), DATA_CEILING_MS);

    // Imagery: rescanned continuously because route content mounts images
    // after the first frame, and each one is awaited until it decodes.
    const tracked = new WeakSet<HTMLImageElement>();
    const scanMedia = () => {
      if (complete["media"]) return;
      const images = Array.from(document.images).filter(
        (img) => img.src && !img.closest("#boot-curtain"),
      );
      for (const img of images) {
        if (tracked.has(img)) continue;
        tracked.add(img);
        mediaState.total += 1;
        if (img.complete) {
          mediaState.loaded += 1;
          continue;
        }
        const settle = () => {
          mediaState.loaded += 1;
          recompute();
        };
        img.addEventListener("load", settle, { once: true });
        img.addEventListener("error", settle, { once: true });
      }
      // Only close the stage once the data stage settled - otherwise an empty
      // first frame would report "all images loaded" before any exist.
      if (complete["data"] && mediaState.loaded >= mediaState.total) mark("media");
      else recompute();
    };
    const mediaTimer = window.setInterval(scanMedia, 120);
    // Never hold the curtain hostage to a slow remote image.
    const mediaCeiling = window.setTimeout(() => mark("media"), MEDIA_CEILING_MS);

    // Window load
    if (document.readyState === "complete") {
      mark("load");
    } else {
      window.addEventListener("load", () => !cancelled && mark("load"), { once: true });
    }
    const loadCeiling = window.setTimeout(() => mark("load"), LOAD_CEILING_MS);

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
        }, EXIT_MS);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearInterval(mediaTimer);
      window.clearInterval(dataPoll);
      window.clearTimeout(dataCeiling);
      window.clearTimeout(mediaCeiling);
      window.clearTimeout(loadCeiling);
    };
  }, [mounted]);

  const active = mounted && !done;

  // Lock scrolling while the curtain is up. Keys stay live, so keyboard and
  // screen-reader users are never trapped.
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
    return () => {
      body.style.overflow = prevBody;
      documentElement.style.overflow = prevHtml;
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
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
                {i < stageIndex ? "- " : ""}
                {s.label}
              </li>
            ))}
          </ul>
          <p className="micro text-muted-foreground">Your whole wardrobe, one tap away.</p>
        </div>
      </div>
    </div>
  );
}
