import { useEffect, useState } from "react";

const BG_REMOVAL_KEY = "drapr.bg-removal";
const FITTING_ROOM_KEY = "drapr.fitting-room";

/** Reads the background-removal preference. Defaults to on. */
export function getBgRemovalEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(BG_REMOVAL_KEY) !== "off";
}

/** Local, device-scoped toggle for client-side garment background removal. */
export function useBgRemoval(): [boolean, (value: boolean) => void] {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(getBgRemovalEnabled());
  }, []);

  function update(value: boolean) {
    setEnabled(value);
    window.localStorage.setItem(BG_REMOVAL_KEY, value ? "on" : "off");
  }

  return [enabled, update];
}

/** What the fitting room had selected last time, kept per device. */
export type FittingRoomSelection = {
  photoId: string | null;
  topId: string | null;
  bottomId: string | null;
  accessoryIds: string[];
};

const EMPTY_SELECTION: FittingRoomSelection = {
  photoId: null,
  topId: null,
  bottomId: null,
  accessoryIds: [],
};

/**
 * Remembers the fitting room picks so moving to the wardrobe and back
 * never wipes what the user had staged.
 */
export function useFittingRoomSelection(): [
  FittingRoomSelection,
  (update: Partial<FittingRoomSelection>) => void,
] {
  const [selection, setSelection] = useState<FittingRoomSelection>(EMPTY_SELECTION);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FITTING_ROOM_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<FittingRoomSelection>;
      setSelection({
        photoId: parsed.photoId ?? null,
        topId: parsed.topId ?? null,
        bottomId: parsed.bottomId ?? null,
        accessoryIds: Array.isArray(parsed.accessoryIds) ? parsed.accessoryIds : [],
      });
    } catch {
      /* corrupt entry — start clean */
    }
  }, []);

  function update(patch: Partial<FittingRoomSelection>) {
    setSelection((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(FITTING_ROOM_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked */
      }
      return next;
    });
  }

  return [selection, update];
}
