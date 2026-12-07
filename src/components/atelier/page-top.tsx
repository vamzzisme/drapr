import type { ReactNode } from "react";

/**
 * The compact top row every app page shares: a modest serif title, an
 * optional muted note under it, and the page's main action on the right.
 * App screens don't shout their own name; the tab bar already says where you are.
 */
export function PageTop({ title, note, action }: { title: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 pb-4 pt-2 sm:pb-6 sm:pt-6">
      <div className="min-w-0">
        <h1 className="display text-display-xs truncate">{title}</h1>
        {note ? <p className="copy-sm mt-0.5 truncate text-muted-foreground">{note}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

/** The dark pill used for a page's main action. */
export const primaryPill =
  "micro inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-5 py-3 text-background shadow-[0_10px_24px_-12px_rgb(0_0_0/0.5)] transition-transform active:scale-[0.97] ink-fill ink-fill-invert disabled:opacity-40";

/**
 * Soft white card with a gentle lift. The radii nest: the card is 28px round
 * with 8px padding, so the photo inside is 20px round and a 40px round button
 * in a corner sits on the same curve.
 */
export const softCard =
  "rounded-[1.75rem] bg-card p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]";
/** The same lift without the padding, for text cards (pricing, legal, share). */
export const softPanel =
  "rounded-[1.75rem] bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]";
/** The photo inside a softCard. */
export const cardMedia = "rounded-[1.25rem]";
