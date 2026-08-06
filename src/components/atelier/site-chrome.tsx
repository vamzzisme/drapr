import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

const NAV = [
  { to: "/", label: "Studio" },
  { to: "/wardrobe", label: "Wardrobe" },
  { to: "/try-on", label: "Try-On" },
  { to: "/looks", label: "Looks" },
  { to: "/settings", label: "Settings" },
] as const;

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-6 px-5 py-4 sm:px-8">
          <Link to="/" className="display text-2xl leading-none tracking-tight">
            ATELIER<span className="text-accent">.</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {NAV.map((item) => {
              const active =
                item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`micro border-b pb-0.5 transition-colors ${
                    active
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-24 border-t border-border">
        <div className="overflow-hidden border-b border-border py-3">
          <div className="marquee-track micro text-muted-foreground">
            {Array.from({ length: 2 }).map((_, i) => (
              <span key={i} className="flex shrink-0">
                {Array.from({ length: 6 }).map((__, j) => (
                  <span key={j} className="px-6">
                    Digital wardrobe · Virtual try-on · No account needed ·
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-end justify-between gap-6 px-5 py-10 sm:px-8">
          <p className="display text-5xl leading-none">Dress the pixel.</p>
          <p className="micro max-w-xs text-muted-foreground">
            Your closet lives on this device's private session. Accounts arrive in a later phase.
          </p>
        </div>
      </footer>
    </div>
  );
}
