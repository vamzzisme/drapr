import type { CSSProperties } from "react";
import { useEffect, useState } from "react";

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

/**
 * The drape-in-progress animation. The photo sits in soft focus while a band of
 * light sweeps down it, a few glints twinkle, and a frosted pill shows the
 * estimated progress. Pure CSS (see `.drape-*` in styles.css), so it costs
 * nothing on slow phones and goes still under reduced motion.
 */
/** Fixed spread of drifting motes (fixed so server and client render the same). */
const MOTES = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 37 + 11) % 96}%`,
  "--s": `${2 + (i % 3) * 1.5}px`,
  "--d": `${3.4 + (i % 5) * 0.7}s`,
  "--delay": `${-((i * 0.53) % 4)}s`,
  "--dx": `${((i * 13) % 21) - 10}px`,
})) as unknown as CSSProperties[];

export function RestyleCanvas({
  src,
  label = "Rendering",
  className = "",
  startedAt,
  showProgress = true,
  fine = false,
}: {
  src?: string | null;
  label?: string;
  className?: string;
  /** When the work began (ms), so the percentage survives a reload; defaults to now. */
  startedAt?: number | undefined;
  showProgress?: boolean;
  /** Drawn by the finer model: the line is green and says so. */
  fine?: boolean | undefined;
}) {
  const { percent, seconds } = useDrapeClock(startedAt, showProgress);
  return (
    <div className={`drape-stage relative h-full w-full overflow-hidden bg-secondary ${className}`}>
      {src ? (
        <img src={src} alt="" aria-hidden className="drape-photo absolute inset-0 h-full w-full object-cover object-top md:object-contain" />
      ) : (
        <div aria-hidden className="drape-aura absolute inset-0" />
      )}
      <div aria-hidden className="drape-sweep absolute inset-x-0 top-0 h-2/5" />
      {[
        [22, 30, 0],
        [70, 22, 0.8],
        [58, 62, 1.6],
        [30, 74, 2.3],
      ].map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          aria-hidden
          className="drape-glint absolute"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s` }}
        />
      ))}
      {MOTES.map((mote, index) => (
        <span key={index} aria-hidden className="drape-mote" style={mote} />
      ))}
      <div
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/35 to-transparent px-4 pb-4 pt-14 text-white"
        role={showProgress ? "progressbar" : undefined}
        aria-label={label}
        aria-valuemin={showProgress ? 0 : undefined}
        aria-valuemax={showProgress ? 100 : undefined}
        aria-valuenow={showProgress ? percent : undefined}
      >
        <p className={`flex items-center gap-2 text-[12px] font-medium ${fine ? "text-emerald-300" : ""}`}>
          <span className={`drape-dot inline-block h-1.5 w-1.5 rounded-full ${fine ? "bg-emerald-300" : "bg-accent"}`} />
          <span className="min-w-0 truncate">{fine ? `Fine-detail model · ${label}` : label}</span>
          {showProgress ? (
            <span className="ml-auto shrink-0 tabular-nums text-white/70">
              {percent}% · {formatElapsed(seconds)}
            </span>
          ) : null}
        </p>
        {showProgress ? (
          <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/20" aria-hidden="true">
            <div
              className="drape-bar h-full rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
