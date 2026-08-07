import { useEffect, useState } from "react";

const BG_REMOVAL_KEY = "drapr.bg-removal";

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
