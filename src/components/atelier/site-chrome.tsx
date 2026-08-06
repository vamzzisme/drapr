import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { FeedbackDialog } from "@/components/atelier/feedback-dialog";
import { RollText } from "@/components/atelier/roll-text";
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
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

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
      // Furthest corner from the entry point — the fill travels exactly this
      // far, so a small chip and a wide CTA flood at the same perceived speed
      // and the colour flip (timed as a fraction of the same transition)
      // always lands as the wave crosses the label.
      const dx = Math.max(event.clientX - rect.left, rect.right - event.clientX);
      const dy = Math.max(event.clientY - rect.top, rect.bottom - event.clientY);
      el.style.setProperty("--ink-max", `${Math.hypot(dx, dy)}px`);
    };
    document.addEventListener("pointerover", mark);
    document.addEventListener("pointerout", mark);
    return () => {
      document.removeEventListener("pointerover", mark);
      document.removeEventListener("pointerout", mark);
    };
  }, []);

  const accountLabel = account?.signedIn
    ? account.profile?.displayName || account.email || "Account"
    : "Sign in";
  const accountTo = account?.signedIn ? "/account" : "/auth";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto grid w-full max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 sm:px-6 md:flex md:justify-between md:gap-6 md:px-8 md:py-4">
          <Link
            to="/"
            className="display min-w-0 truncate text-display-xs leading-none tracking-tight"
          >
            DRAPR<span className="text-accent">.</span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-x-5 md:flex lg:gap-x-7">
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
                  <RollText text={item.label} />
                </Link>
              );
            })}
            <Link
              to={accountTo}
              className={`micro ink-fill max-w-[220px] shrink-0 truncate border px-3 py-1.5 ${
                pathname.startsWith("/account")
                  ? "border-foreground bg-foreground text-background"
                  : account?.signedIn
                    ? "border-border hover:border-foreground"
                    : "border-foreground"
              }`}
            >
              {accountLabel}
            </Link>
          </nav>

          {/* Mobile trigger */}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="micro inline-flex shrink-0 items-center gap-2 border border-foreground px-3 py-2 md:hidden"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            Menu
          </button>
        </div>

        {/* Mobile panel */}
        {menuOpen ? (
          <div className="border-t border-border bg-background md:hidden">
            <nav className="mx-auto flex w-full max-w-[1600px] flex-col px-4 pb-4 pt-2 sm:px-6">
              {NAV.map((item) => {
                const active =
                  item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`display flex items-center justify-between border-b border-border py-3 text-display-xs ${
                      active ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {item.label}
                    {active ? <span className="text-accent">•</span> : null}
                  </Link>
                );
              })}
              <Link
                to={accountTo}
                className="micro mt-4 block truncate border border-foreground px-4 py-3 text-center"
              >
                {accountLabel}
              </Link>
            </nav>
          </div>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-16 border-t border-border sm:mt-24">
        <div className="overflow-hidden border-b border-border py-3">
          <div className="marquee-track micro text-muted-foreground">
            {Array.from({ length: 2 }).map((_, i) => (
              <span key={i} className="flex shrink-0">
                {Array.from({ length: 6 }).map((__, j) => (
                  <span key={j} className="px-4 sm:px-6">
                    Digital wardrobe · Virtual try-on · AI auto-tagging ·
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 py-10 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:px-8">
          <p className="display text-display-sm">Dress the pixel.</p>
          <div className="flex w-full max-w-xs flex-col items-start gap-3">
            <p className="micro text-muted-foreground leading-relaxed">
              Signed out, your closet lives on this device. Sign in and it follows you everywhere.
            </p>
            <FeedbackDialog />
          </div>
        </div>
      </footer>
    </div>
  );
}
