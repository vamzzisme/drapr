import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { FeedbackDialog } from "@/components/atelier/feedback-dialog";
import { accountQuery } from "@/lib/queries";

const NAV = [
  { to: "/", label: "Studio" },
  { to: "/wardrobe", label: "Wardrobe" },
  { to: "/try-on", label: "Try-On" },
  { to: "/looks", label: "Looks" },
  { to: "/settings", label: "Settings" },
] as const;

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: account } = useQuery(accountQuery);

  // Track where the pointer enters/leaves an ink-fill control so the fill
  // originates from that exact point.
  useEffect(() => {
    const mark = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>(".ink-fill");
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      el.style.setProperty("--my", `${event.clientY - rect.top}px`);
    };
    document.addEventListener("pointerover", mark);
    document.addEventListener("pointerout", mark);
    return () => {
      document.removeEventListener("pointerover", mark);
      document.removeEventListener("pointerout", mark);
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-6 px-5 py-4 sm:px-8">
          <Link to="/" className="display text-2xl leading-none tracking-tight">
            DRAPR<span className="text-accent">.</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {NAV.map((item) => {
              const active =
                item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`micro nav-underline relative block transition-colors ${
                    active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="roll relative block overflow-hidden">
                    <span className="roll-line block">{item.label}</span>
                    <span aria-hidden className="roll-line roll-line-ghost block">
                      {item.label}
                    </span>
                  </span>
                </Link>
              );
            })}
            {account?.signedIn ? (
              <Link
                to="/account"
                className={`micro ink-fill border px-3 py-1.5 ${
                  pathname.startsWith("/account")
                    ? "border-foreground bg-foreground text-background"
                    : "border-border hover:border-foreground"
                }`}
              >
                {account.profile?.displayName || account.email || "Account"}
              </Link>
            ) : (
              <Link
                to="/auth"
                className="micro ink-fill border border-foreground px-3 py-1.5"
              >
                Sign in
              </Link>
            )}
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
                    Digital wardrobe · Virtual try-on · AI auto-tagging ·
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-end justify-between gap-6 px-5 py-10 sm:px-8">
          <p className="display text-5xl leading-none">Dress the pixel.</p>
          <div className="flex max-w-xs flex-col items-start gap-3">
            <p className="micro text-muted-foreground">
              Signed out, your closet lives on this device. Sign in and it follows you everywhere.
            </p>
            <FeedbackDialog />
          </div>
        </div>
      </footer>
    </div>
  );
}
