/**
 * What's new in Drapr, plus offers and coupons. Newest first.
 *
 * To post something, add an entry at the top with a new `id`. Offers carry a
 * `code` people can copy. Read state lives on the device (localStorage).
 * ponytail: one feed for everyone, shipped with the app. Move to a table when
 * notices need to target one person (a finished drape, a personal coupon).
 */
export type Notice = {
  id: string;
  /** ISO date, shown as "5 Dec". */
  date: string;
  kind: "update" | "offer";
  title: string;
  body: string;
  /** Where tapping it goes. */
  to?: "/studio" | "/wardrobe" | "/try-on" | "/stylist" | "/pricing";
  view?: "results";
  /** Coupon code to copy, for offers. */
  code?: string;
};

export const NOTICES: Notice[] = [
  {
    id: "2026-12-05-crop",
    date: "2026-12-05",
    kind: "update",
    title: "Better cropping",
    body: "Adding a photo now gives you a crop box to move and resize, with a grid. Body shots keep the Try on shape.",
    to: "/try-on",
  },
  {
    id: "2026-12-05-compare",
    date: "2026-12-05",
    kind: "update",
    title: "Compare two looks",
    body: "On Results, tap Compare and pick two looks. The stylist marks the one it prefers.",
    to: "/try-on",
    view: "results",
  },
  {
    id: "2026-12-05-roulette",
    date: "2026-12-05",
    kind: "update",
    title: "Outfit roulette",
    body: "Home spins a random outfit from your wardrobe. Pick Casual, Streetwear, Formal or Ethnic to narrow it down.",
    to: "/studio",
  },
];

const SEEN_KEY = "drapr.notices-seen";

export function seenNotices(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const CLEARED_KEY = "drapr.notices-cleared";

export function clearedNotices(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(CLEARED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/** Hides notices on this device; new ones still arrive. */
export function clearNotices(ids: string[]): Set<string> {
  const next = new Set([...clearedNotices(), ...ids]);
  try {
    window.localStorage.setItem(CLEARED_KEY, JSON.stringify([...next]));
  } catch {
    // Storage blocked: cleared until the page reloads.
  }
  return next;
}

export function markNoticesSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(NOTICES.map((notice) => notice.id)));
  } catch {
    // Storage blocked: the dot just stays.
  }
}
