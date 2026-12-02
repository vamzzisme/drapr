import { useEffect, useRef, useState } from "react";

type Particle = {
  x: number;
  y: number;
  homeY: number;
  vx: number;
  vy: number;
  r: number;
  g: number;
  b: number;
  life: number;
  speed: number;
};

const STEP = 4; // sample every Nth pixel
const SIZE = 1.8; // particle edge in px
const CYCLE = 3; // seconds for a full dissolve cycle

/**
 * Sand-dissolve rendering animation.
 *
 * Samples the source image into coloured particles that float upward and fade,
 * looping for as long as a render is in flight. Falls back to a quiet grain
 * field when no source image is available.
 */
/** A typical Drapr Free render, end to end. */
const EXPECTED_SECONDS = 40;

/**
 * Estimated progress. Engines don't report real progress, so this follows the
 * clock: about 80% at the typical render time, then it slows and holds at 99%
 * until the result arrives, so it never claims to be done early.
 */
export function estimatedPercent(elapsedSeconds: number, expectedSeconds = EXPECTED_SECONDS): number {
  const tau = expectedSeconds / Math.log(5);
  return Math.min(99, Math.max(1, Math.round(100 * (1 - Math.exp(-Math.max(0, elapsedSeconds) / tau)))));
}

/** "0:42", "1:05": time since a drape began. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Estimated percent and seconds elapsed since `startedAt`, ticking while `active`. */
export function useDrapeClock(startedAt: number | undefined, active: boolean): { percent: number; seconds: number } {
  const [origin] = useState(() => startedAt ?? Date.now());
  const begin = startedAt ?? origin;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [active]);
  const seconds = (now - begin) / 1000;
  return { percent: estimatedPercent(seconds), seconds };
}

export function RestyleCanvas({
  src,
  label = "Rendering",
  className = "",
  startedAt,
  showProgress = true,
}: {
  src?: string | null;
  label?: string;
  className?: string;
  /** When the work began (ms), so the percentage survives a reload; defaults to now. */
  startedAt?: number | undefined;
  showProgress?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { percent, seconds } = useDrapeClock(startedAt, showProgress);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let cancelled = false;
    let particles: Particle[] = [];

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    function sizeCanvas() {
      const rect = canvas!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.max(1, Math.round(rect.width * dpr));
      canvas!.height = Math.max(1, Math.round(rect.height * dpr));
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: rect.width, h: rect.height };
    }

    let { w, h } = sizeCanvas();

    function seedFromImage(image: HTMLImageElement) {
      const off = document.createElement("canvas");
      const cols = Math.max(1, Math.floor(w / STEP));
      const rows = Math.max(1, Math.floor(h / STEP));
      off.width = cols;
      off.height = rows;
      const octx = off.getContext("2d", { willReadFrequently: true });
      if (!octx) return;

      // cover-fit the source into the sampling grid
      const scale = Math.max(cols / image.width, rows / image.height);
      const dw = image.width * scale;
      const dh = image.height * scale;
      octx.drawImage(image, (cols - dw) / 2, (rows - dh) / 2, dw, dh);

      const { data } = octx.getImageData(0, 0, cols, rows);
      const next: Particle[] = [];
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const i = (y * cols + x) * 4;
          if (data[i + 3]! < 24) continue;
          const px = x * STEP;
          const py = y * STEP;
          next.push({
            x: px,
            y: py,
            homeY: py,
            vx: (Math.random() - 0.5) * 0.25,
            vy: -(0.25 + Math.random() * 0.9),
            r: data[i]!,
            g: data[i + 1]!,
            b: data[i + 2]!,
            // stagger so the dissolve rolls from the bottom of the frame up
            life: (py / Math.max(1, h)) * 0.6 + Math.random() * 0.4,
            speed: 0.5 + Math.random() * 0.6,
          });
        }
      }
      particles = next;
    }

    function seedGrain() {
      const next: Particle[] = [];
      const count = Math.floor((w * h) / 110);
      // Ink-coloured dots: near-black on paper, near-white in dark mode.
      const ink = document.documentElement.classList.contains("dark") ? 235 : 24;
      for (let i = 0; i < count; i += 1) {
        const py = Math.random() * h;
        next.push({
          x: Math.random() * w,
          y: py,
          homeY: py,
          vx: (Math.random() - 0.5) * 0.2,
          vy: -(0.2 + Math.random() * 0.7),
          r: ink,
          g: ink,
          b: ink,
          life: Math.random(),
          speed: 0.4 + Math.random() * 0.7,
        });
      }
      particles = next;
    }

    let last = performance.now();

    function tick(now: number) {
      if (cancelled) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx!.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.life += (dt / CYCLE) * p.speed;
        if (p.life >= 1) {
          // respawn at its original pixel home
          p.life = 0;
          p.x += (Math.random() - 0.5) * 2;
          p.y = p.homeY;
        }
        const drift = p.life * p.life * 90;
        const x = p.x + p.vx * drift + Math.sin((p.life + p.homeY) * 6) * 3;
        const y = p.y + p.vy * drift;
        const alpha = Math.min(1, p.life * 4) * (1 - p.life) * 0.9;
        if (alpha <= 0.01) continue;
        ctx!.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha})`;
        ctx!.fillRect(x, y, SIZE, SIZE);
      }
      frame = requestAnimationFrame(tick);
    }

    function start() {
      last = performance.now();
      if (reduced) {
        // single static frame for reduced-motion users
        tick(last);
        cancelAnimationFrame(frame);
        return;
      }
      frame = requestAnimationFrame(tick);
    }

    if (src) {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        if (cancelled) return;
        seedFromImage(image);
        start();
      };
      image.onerror = () => {
        if (cancelled) return;
        seedGrain();
        start();
      };
      image.src = src;
    } else {
      seedGrain();
      start();
    }

    const onResize = () => {
      const next = sizeCanvas();
      w = next.w;
      h = next.h;
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [src]);

  return (
    <div className={`relative h-full w-full overflow-hidden bg-secondary ${className}`}>
      {src ? (
        <img
          src={src}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
        />
      ) : null}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {showProgress ? (
        <div
          className="absolute inset-0 flex items-center justify-center"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <p className="display text-display-md tabular-nums leading-none text-foreground drop-shadow-sm">
            {percent}
            <span className="text-display-sm">%</span>
          </p>
        </div>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 p-3">
        <p className="micro flex items-center gap-2 text-foreground">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
          {label}…
          {showProgress ? <span className="ml-auto tabular-nums">{formatElapsed(seconds)}</span> : null}
        </p>
        {showProgress ? (
          <div className="mt-2 h-0.5 w-full bg-foreground/15" aria-hidden="true">
            <div className="h-0.5 bg-foreground transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
