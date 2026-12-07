import { useSyncExternalStore } from "react";

/**
 * The drape in progress, kept outside the Try on page so leaving the page (or
 * the browser tab) and coming back still shows the drape animation. Mirrored
 * to sessionStorage so a phone that reloads a backgrounded tab keeps it too.
 */
export type DrapeSession = {
  /** When the drape began (ms), so the percentage carries on. */
  since: number;
  /** The queued job, hidden from results until every step has run. */
  finishingId: string | null;
  /** Which step is running, for the animation's label. */
  stage: "cutting" | "adding" | "face" | "details" | null;
  /** On the finer (9B) model; the loading line shows it in green. */
  fine?: boolean;
  /** True while this page load is driving the drape; false after a reload. */
  live: boolean;
};

const KEY = "drapr:drape";
/** Past this a drape is treated as dead, whatever the job says. */
export const DRAPE_STALE_MS = 6 * 60_000;

let state: DrapeSession | null = read();
const listeners = new Set<() => void>();

function read(): DrapeSession | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as DrapeSession | null;
    if (!saved || Date.now() - saved.since > DRAPE_STALE_MS) return null;
    return { ...saved, live: false };
  } catch {
    return null;
  }
}

/** Starts, updates or (with null) ends the drape session. */
export function setDrape(next: Partial<DrapeSession> | null) {
  state =
    next === null
      ? null
      : { ...(state ?? { since: Date.now(), finishingId: null, stage: null, live: true }), ...next };
  try {
    if (state) sessionStorage.setItem(KEY, JSON.stringify(state));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode: memory only */
  }
  listeners.forEach((listener) => listener());
}

export function useDrape(): DrapeSession | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => null,
  );
}

/** The current session outside React, for code running after the page unmounted. */
export function getDrape(): DrapeSession | null {
  return state;
}
