/**
 * Character-level text roll. Each glyph gets its own overflow-hidden shutter
 * containing the real character and a ghost stacked beneath it; on hover of
 * the nearest link/button the stack slides up, staggered left-to-right.
 */
export function RollText({
  text,
  stagger = 22,
  className = "",
}: {
  text: string;
  /** ms of delay added per character */
  stagger?: number;
  className?: string;
}) {
  const chars = Array.from(text);

  return (
    <span className={`roll ${className}`} aria-label={text}>
      {chars.map((char, i) => (
        <span key={`${char}-${i}`} aria-hidden className="roll-char">
          <span className="roll-stack" style={{ "--roll-delay": `${i * stagger}ms` } as React.CSSProperties}>
            <span>{char === " " ? "\u00A0" : char}</span>
            <span>{char === " " ? "\u00A0" : char}</span>
          </span>
        </span>
      ))}
    </span>
  );
}
