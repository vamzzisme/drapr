import { Link, useRouterState } from "@tanstack/react-router";

const TABS = [
  { to: "/studio", label: "Studio" },
  { to: "/wardrobe", label: "Wardrobe" },
  { to: "/try-on", label: "Fitting Room" },
  { to: "/looks", label: "Looks" },
  { to: "/stats", label: "Stats" },
] as const;

/** Sticky switcher so the wardrobe and fitting room are always one tap apart. */
export function ClosetTabs() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div
      data-testid="closet-tabs"
      className="sticky top-[57px] z-30 -mx-4 -mt-6 mb-8 border-b border-border bg-background/90 backdrop-blur sm:-mx-8 sm:-mt-8 sm:mb-10 md:top-[73px]"
    >
      <div className="mx-auto flex w-full max-w-[1600px] gap-1 overflow-x-auto px-4 py-3 sm:px-8">
        {TABS.map((tab) => {
          const active = pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`micro shrink-0 whitespace-nowrap border px-4 py-2 transition-colors ${
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
