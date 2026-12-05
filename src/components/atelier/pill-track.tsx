import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type PillOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; count?: number };

/**
 * A row of pills with one dark highlight that slides to the picked pill
 * (Wardrobe categories, Results All / Saved). Scrolls sideways when it overflows.
 */
export function PillTrack<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: PillOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const active = track.current?.querySelector<HTMLElement>('[aria-checked="true"]');
      if (!active) return;
      setMark({ left: active.offsetLeft, width: active.offsetWidth });
      // Keep the picked pill in view sideways only (never scroll the page).
      const scroller = track.current?.parentElement;
      if (scroller && scroller.scrollWidth > scroller.clientWidth) {
        const box = scroller.getBoundingClientRect();
        const pill = active.getBoundingClientRect();
        if (pill.left < box.left || pill.right > box.right) {
          scroller.scrollBy({ left: pill.left - box.left - 16, behavior: "smooth" });
        }
      }
    };
    place();
    // Labels change width when the font loads or counts change.
    const observer = new ResizeObserver(place);
    if (track.current) observer.observe(track.current);
    return () => observer.disconnect();
  }, [value, options.length]);

  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label={label}
      className={`relative flex w-max gap-0.5 rounded-full bg-secondary p-1 ${className}`}
    >
      {mark ? (
        <span
          aria-hidden
          className="absolute inset-y-1 rounded-full bg-foreground shadow-sm transition-[left,width] duration-300 ease-out"
          style={{ left: mark.left, width: mark.width }}
        />
      ) : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`ui-label relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 transition-colors duration-300 ${
              active ? "text-background" : "text-muted-foreground"
            } ${active && !mark ? "bg-foreground" : ""}`}
          >
            {option.icon}
            {option.label}
            {option.count != null ? <span className="tabular-nums opacity-60">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
