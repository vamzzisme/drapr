const DOT_GRID = Array.from({ length: 96 }, (_, index) => index);

export function GeneratingCanvas({ label = "Rendering" }: { label?: string }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-secondary">
      {/* drifting dot field */}
      <div
        className="absolute inset-0 grid grid-cols-8 place-items-center p-3"
        style={{ animation: "grain-drift 9s ease-in-out infinite" }}
      >
        {DOT_GRID.map((index) => (
          <span
            key={index}
            className="block h-[3px] w-[3px] rounded-full bg-foreground"
            style={{
              animation: `dot-pulse ${1.4 + ((index % 7) * 0.18)}s ease-in-out infinite`,
              animationDelay: `${(index % 13) * 0.11}s`,
            }}
          />
        ))}
      </div>

      {/* grain wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 mix-blend-multiply"
        style={{
          animation: "grain-flicker 1.1s steps(3, end) infinite",
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/></filter><rect width='120' height='120' filter='url(%23n)' opacity='0.5'/></svg>\")",
        }}
      />

      {/* sweeping sheen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 h-1/3 bg-gradient-to-b from-transparent via-accent/35 to-transparent"
        style={{ animation: "sheen-sweep 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
      />

      <div className="absolute inset-x-0 bottom-0 p-3">
        <p className="micro flex items-center gap-2 text-foreground">
          <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          {label}…
        </p>
      </div>
    </div>
  );
}