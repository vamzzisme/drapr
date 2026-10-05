import { useState } from "react";

/**
 * A body shot and its draped result, one over the other, with a divider the
 * visitor drags. The divider is a native range input, so it works with touch,
 * mouse and the keyboard (arrow keys) and is announced by screen readers.
 */
export function BeforeAfter({
  before,
  after,
  beforeAlt,
  afterAlt,
}: {
  before: string;
  after: string;
  beforeAlt: string;
  afterAlt: string;
}) {
  const [split, setSplit] = useState(50);
  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <img src={after} alt={afterAlt} className="absolute inset-0 h-full w-full object-cover" />
      <img
        src={before}
        alt={beforeAlt}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-px bg-background"
        style={{ left: `${split}%` }}
      >
        <span className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background bg-foreground/60 backdrop-blur" />
      </span>
      <span className="micro pointer-events-none absolute left-3 top-3 bg-background/85 px-2 py-1">
        Before
      </span>
      <span className="micro pointer-events-none absolute right-3 top-3 bg-background/85 px-2 py-1">
        Draped
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(event) => setSplit(Number(event.target.value))}
        aria-label="Compare the photo before and after the try-on"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
