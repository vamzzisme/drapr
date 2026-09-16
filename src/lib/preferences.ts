import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { fittingRoomQuery } from "./queries";
import { putFittingRoom } from "./wardrobe.functions";

const BG_REMOVAL_KEY = "drapr.bg-removal";
const FITTING_ROOM_KEY = "drapr.fitting-room";

/** Reads the background-removal preference. Defaults to off. */
export function getBgRemovalEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(BG_REMOVAL_KEY) === "on";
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
 * Remembers the fitting room picks.
 *
 * localStorage paints instantly on the device, while the closet row is the
 * source of truth - so the same staged look shows up on any browser or phone
 * the account signs in from.
 */
export function useFittingRoomSelection(): [
  FittingRoomSelection,
  (update: Partial<FittingRoomSelection>) => void,
] {
  const [selection, setSelection] = useState<FittingRoomSelection>(EMPTY_SELECTION);
  const queryClient = useQueryClient();
  const { data: remote } = useQuery(fittingRoomQuery);
  const hydratedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localRef = useRef<FittingRoomSelection>(EMPTY_SELECTION);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FITTING_ROOM_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<FittingRoomSelection>;
      const local: FittingRoomSelection = {
        photoId: parsed.photoId ?? null,
        topId: parsed.topId ?? null,
        bottomId: parsed.bottomId ?? null,
        accessoryIds: Array.isArray(parsed.accessoryIds) ? parsed.accessoryIds : [],
      };
      localRef.current = local;
      if (!hydratedRef.current) setSelection(local);
    } catch {
      /* corrupt entry - start clean */
    }
  }, []);

  // First server answer wins when it holds a look; otherwise push whatever this
  // device had staged up to the account so the next device inherits it.
  useEffect(() => {
    if (!remote || hydratedRef.current) return;
    hydratedRef.current = true;
    const remoteHasLook =
      Boolean(remote.photoId || remote.topId || remote.bottomId) ||
      remote.accessoryIds.length > 0;
    if (remoteHasLook) {
      setSelection(remote);
      try {
        window.localStorage.setItem(FITTING_ROOM_KEY, JSON.stringify(remote));
      } catch {
        /* storage full or blocked */
      }
      return;
    }
    const local = localRef.current;
    const localHasLook =
      Boolean(local.photoId || local.topId || local.bottomId) || local.accessoryIds.length > 0;
    if (localHasLook) void push(local);
  }, [remote]);

  async function push(next: FittingRoomSelection) {
    try {
      await putFittingRoom({ data: next });
      queryClient.setQueryData(fittingRoomQuery.queryKey, next);
    } catch {
      /* offline or signed out - the device copy still holds */
    }
  }

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  function update(patch: Partial<FittingRoomSelection>) {
    setSelection((prev) => {
      const next = { ...prev, ...patch };
      localRef.current = next;
      try {
        window.localStorage.setItem(FITTING_ROOM_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked */
      }
      // Debounced so rapid rail taps collapse into one write.
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void push(next), 500);
      return next;
    });
  }

  return [selection, update];
}
