import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Github,
  House,
  Instagram,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  Pause,
  Play,
  Settings as SettingsIcon,
  ShieldCheck,
  Shirt,
  Sparkles,
  Tag,
  X as CloseIcon,
  Images,
  Compass,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { FeedbackDialog } from "@/components/atelier/feedback-dialog";
import { FirstRun, startTour } from "@/components/atelier/first-run";
import { AllowanceMeter, FreeQuotaBanner } from "@/components/atelier/allowance-meter";
import { NotificationsBell } from "@/components/atelier/notifications-bell";
import { RollText } from "@/components/atelier/roll-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { backend } from "@/lib/backend";
import { clearAccountLocalData } from "@/lib/preferences";
import { accountQuery, adminStatusQuery } from "@/lib/queries";

/** lucide ships no X/Twitter brand mark, so the wordmark glyph lives here. */
function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
    </svg>
  );
}

/** The places a signed-in user lives - one level, no inner tabs. Home is the studio dashboard.
 * Results is Try on's results view (?view=results). Looks is archived for now. */
const NAV = [
  { to: "/studio", label: "Home", icon: House },
  { to: "/wardrobe", label: "Wardrobe", icon: Shirt },
  { to: "/try-on", label: "Try on", icon: Sparkles },
  { to: "/try-on", label: "Results", icon: Images, view: "results" },
  { to: "/stylist", label: "Stylist", icon: MessageCircle },
] as const;

type NavItem = { to: string; view?: string };

/** The walkthrough finds nav buttons by this tag ("Try on" → "try-on"). */
const tourTag = (label: string) => label.toLowerCase().replace(/\s+/g, "-");

/** Try on and Results share a route; the `view` search param tells them apart. */
function isActive(item: NavItem, pathname: string, view: unknown): boolean {
  if (item.to === "/") return pathname === "/";
  if (!pathname.startsWith(item.to)) return false;
  return item.to !== "/try-on" || (item.view === "results") === (view === "results");
}

/** Instagram, GitHub and X, shared by the footer and the mobile menu. */
function SocialLinks() {
  const links = [
    { href: "https://instagram.com/thevxmzstudio", label: "Instagram", icon: <Instagram className="h-4 w-4" /> },
    { href: "https://github.com/vamzzisme", label: "GitHub", icon: <Github className="h-4 w-4" /> },
    { href: "https://x.com/heyvxmz", label: "X", icon: <XLogo className="h-3.5 w-3.5" /> },
  ];
  return (
    <div className="flex items-center gap-1">
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
          className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          {link.icon}
        </a>
      ))}
    </div>
  );
}

/** Footer-only product links - deliberately kept out of the navbar. */
// The extension is archived for now; its page redirects home.
const FOOTER_PRODUCT = [
  { to: "/pricing", label: "Pricing" },
] as const;

/** Icons for the phone menu rows. */
const MENU_ICONS: Record<string, typeof House> = { Home: House, Pricing: Tag, Owner: ShieldCheck };

const FOOTER_SUPPORT = [
  { to: "/privacy", label: "Privacy" },
  { to: "/terms", label: "Terms" },
] as const;

const STUDIO_URL = "https://thevxmzstudio.vercel.app";

const MARQUEE = [
  "Every piece you own, catalogued",
  "Drape it on your own photo",
  "Looks built from your wardrobe",
  "Tagged the moment you upload",
] as const;

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const view = useRouterState({ select: (state) => (state.location.search as { view?: unknown }).view });
  const { data: account } = useQuery(accountQuery);
  const { data: adminStatus } = useQuery(adminStatusQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const navigatedAwayRef = useRef(false);

  // Close the mobile menu whenever the route changes. The cleanup in the
  // drawer effect below hands focus back to the trigger, so a link tap never
  // strands keyboard or screen-reader focus on a removed element.
  useEffect(() => {
    setMenuOpen((open) => {
      if (open) navigatedAwayRef.current = true;
      return false;
    });
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = () =>
      Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    // Move focus into the drawer so screen readers and keyboards land inside it.
    const raf = requestAnimationFrame(() => {
      (focusables()[0] ?? drawerRef.current)?.focus();
    });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      // Focus trap: cycle within the drawer.
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const current = document.activeElement as HTMLElement | null;
      if (!drawerRef.current?.contains(current)) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      // Closed by a link tap: move focus to the new page's content.
      // Closed in place (Esc, backdrop, X): hand focus back to the trigger.
      if (navigatedAwayRef.current) {
        navigatedAwayRef.current = false;
        mainRef.current?.focus();
      } else {
        (triggerRef.current ?? previouslyFocused)?.focus?.();
      }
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
      // Furthest corner from the entry point - the fill travels exactly this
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

  // Studio, wardrobe and stylist are account-only surfaces; guests see the
  // public home instead.
  const baseNav = account?.signedIn ? NAV : ([{ to: "/", label: "Home" }] as const);

  const navItems = adminStatus?.isAdmin
    ? [...baseNav, { to: "/feedback", label: "Owner" } as const]
    : baseNav;

  // Phones: the main tabs live in the bottom bar, so the menu keeps only the rest.
  const menuItems = account?.signedIn
    ? [
        ...FOOTER_PRODUCT,
        ...(adminStatus?.isAdmin ? [{ to: "/feedback", label: "Owner" } as const] : []),
      ]
    : navItems;

  // The phone tab bar is for the signed-in app; shared look pages are for visitors.
  const showTabBar = Boolean(account?.signedIn) && !pathname.startsWith("/look/");
  // The footer (and its ticker) belongs to the public landing page only; inside
  // the app every screen ends cleanly above the tab bar, like a native app.
  const showFooter = pathname === "/";

  const accountLabel = account?.signedIn
    ? account.profile?.displayName || account.email || "Account"
    : "Sign in";
  const accountTo = account?.signedIn ? "/settings" : "/auth";
  const accountInitial = (accountLabel.trim().charAt(0) || "D").toUpperCase();

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await backend.auth.signOut();
    if (error) {
      setSigningOut(false);
      return;
    }
    clearAccountLocalData();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div
      className={`flex min-h-screen flex-col bg-background ${
        showTabBar ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-0" : ""
      }`}
    >
      <a
        href="#main"
        className="micro sr-only z-[300] bg-foreground px-4 py-3 text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 [view-transition-name:site-header] bg-background/85 backdrop-blur">
        <div className="mx-auto grid w-full max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 sm:px-6 md:flex md:justify-between md:gap-6 md:px-8 md:py-4">
          <Link
            to="/"
            className="wordmark min-w-0 truncate text-display-xs leading-none tracking-tight"
          >
            DRAPR<span className="text-accent">.</span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-x-5 md:flex lg:gap-x-7">
            {navItems.map((item) => {
              const active = isActive(item, pathname, view);
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  search={"view" in item ? { view: item.view } : {}}
                  data-tour={tourTag(item.label)}
                  className={`micro nav-underline relative block transition-colors ${active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <RollText text={item.label} />
                </Link>
              );
            })}
            {account?.signedIn ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="h-10 max-w-[230px] border-border bg-background px-2 shadow-none hover:border-foreground hover:bg-background hover:text-foreground"
                    aria-label={`Open user menu for ${accountLabel}`}
                  >
                    <Avatar className="h-7 w-7 border border-border">
                      {account.profile?.avatarUrl ? (
                        <AvatarImage src={account.profile.avatarUrl} alt="" className="object-cover" />
                      ) : null}
                      <AvatarFallback className="micro text-micro-sm">
                        {accountInitial}
                      </AvatarFallback>
                    </Avatar>
                    <span className="micro min-w-0 truncate">{accountLabel}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={8}
                  className="w-72 border-border bg-popover p-0 shadow-none"
                >
                  <div className="px-4 py-4">
                    <p className="micro truncate">{accountLabel}</p>
                    <p className="copy-sm mt-1 truncate text-muted-foreground">{account.email}</p>
                  </div>
                  <DropdownMenuSeparator className="m-0 bg-border" />
                  <DropdownMenuItem asChild className="px-4 py-3 focus:bg-secondary">
                    <Link to="/settings" className="ui-label cursor-pointer">
                      <SettingsIcon aria-hidden="true" />
                      Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => window.setTimeout(startTour, 0)}
                    className="ui-label cursor-pointer px-4 py-3 focus:bg-secondary"
                  >
                    <Compass aria-hidden="true" />
                    How Drapr works
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="m-0 bg-border" />
                  {/* Desktop has no footer on most pages, so the legal pages live here too. */}
                  <div className="flex gap-4 px-4 py-3">
                    {FOOTER_SUPPORT.map((item) => (
                      <DropdownMenuItem
                        key={item.to}
                        asChild
                        className="micro p-0 text-muted-foreground focus:bg-transparent focus:text-foreground"
                      >
                        <Link to={item.to} className="cursor-pointer hover:text-foreground">
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </div>
                  <DropdownMenuSeparator className="m-0 bg-border" />
                  <DropdownMenuItem
                    disabled={signingOut}
                    // Wait for the menu to finish closing before the dialog takes focus.
                    onSelect={() => window.setTimeout(() => setConfirmSignOut(true), 0)}
                    className="micro cursor-pointer gap-2 px-4 py-3 text-destructive focus:bg-secondary focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    {signingOut ? "Logging out…" : "Log out"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild variant="outline" className="ink-fill micro h-10 border-foreground shadow-none">
                <Link to={accountTo}>Sign in</Link>
              </Button>
            )}
            {account?.signedIn ? (
              <>
                <AllowanceMeter />
                <NotificationsBell />
              </>
            ) : null}
          </nav>

          {/* Phones only: a third header item on desktop would pull the nav to the middle. */}
          <div className="flex items-center gap-2 md:hidden">
          {account?.signedIn ? (
              <>
                <AllowanceMeter />
                <NotificationsBell />
              </>
            ) : null}
          {/* Mobile trigger */}
          <Button
            type="button"
            variant="outline"
            ref={triggerRef}
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-haspopup="dialog"
            className="h-11 w-11 shrink-0 rounded-full border-0 bg-card p-0 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] md:hidden"
          >
            {menuOpen ? (
              <CloseIcon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          </div>
        </div>
        {account?.signedIn ? <FreeQuotaBanner /> : null}
      </header>

      {/* Mobile panel - kept OUTSIDE <header>: the header's backdrop-blur
          creates a containing block, which would size these fixed layers to
          the header and blow up page height on phones. */}
      {menuOpen ? (
        <div className="md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-[55] bg-foreground/30 backdrop-blur-sm animate-in fade-in duration-200"
          />
          <nav
            id="mobile-nav-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            tabIndex={-1}
            className="fixed bottom-2 right-2 top-2 z-[60] flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto overscroll-contain rounded-[2rem] bg-background p-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.5)] outline-none animate-in slide-in-from-right duration-300 ease-out"
          >
            <div className="flex items-center justify-between py-1 pl-2">
              <span className="wordmark text-display-xs leading-none">
                DRAPR<span className="text-accent">.</span>
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-[0_6px_16px_-10px_rgb(0_0_0/0.4)] transition-transform active:scale-95"
              >
                <CloseIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {account?.signedIn ? (
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                aria-label={`Account: ${accountLabel}`}
                className="flex items-center gap-3 rounded-[1.5rem] bg-card p-2 pr-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]"
              >
                <Avatar className="h-12 w-12 rounded-full">
                  {account.profile?.avatarUrl ? (
                    <AvatarImage src={account.profile.avatarUrl} alt="" className="object-cover" />
                  ) : null}
                  <AvatarFallback className="ui-label rounded-full bg-foreground text-background">
                    {accountInitial}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="copy-sm block truncate font-medium">{accountLabel}</span>
                  <span className="copy-sm block truncate text-muted-foreground">{account.email}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            ) : null}
            <div className="rounded-[1.5rem] bg-card p-1.5">
              {[
                ...menuItems.map((item) => ({
                  key: item.label,
                  label: item.label,
                  icon: MENU_ICONS[item.label] ?? ArrowUpRight,
                  link: item,
                })),
                ...(account?.signedIn
                  ? [{ key: "settings", label: "Settings", icon: SettingsIcon, link: { to: "/settings" } as const }]
                  : []),
              ].map(({ key, label, icon: Icon, link }) => {
                const active = isActive(link, pathname, view);
                return (
                  <Link
                    key={key}
                    to={link.to}
                    search={"view" in link ? { view: link.view } : {}}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-[1.1rem] p-1.5 pr-3 transition-colors ${
                      active ? "bg-foreground text-background" : "hover:bg-secondary"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        active ? "bg-background/15" : "bg-secondary"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="copy-sm flex-1 font-medium">{label}</span>
                    <ChevronRight className="h-4 w-4 opacity-50" aria-hidden="true" />
                  </Link>
                );
              })}
              {account?.signedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    window.setTimeout(startTour, 350);
                  }}
                  className="flex w-full items-center gap-3 rounded-[1.1rem] p-1.5 pr-3 text-left transition-colors hover:bg-secondary"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="copy-sm flex-1 font-medium">How Drapr works</span>
                  <ChevronRight className="h-4 w-4 opacity-50" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setFeedbackOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-[1.1rem] p-1.5 pr-3 text-left transition-colors hover:bg-secondary"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary">
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="copy-sm flex-1 font-medium">Send feedback</span>
                <ChevronRight className="h-4 w-4 opacity-50" aria-hidden="true" />
              </button>
            </div>
            {account?.signedIn ? (
              <button
                type="button"
                disabled={signingOut}
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmSignOut(true);
                }}
                className="flex items-center gap-3 rounded-[1.5rem] bg-card p-3 pl-3.5 text-left text-destructive transition-colors hover:bg-destructive/5 disabled:opacity-40"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="copy-sm font-medium">{signingOut ? "Logging out…" : "Log out"}</span>
              </button>
            ) : (
              <Link
                to={accountTo}
                onClick={() => setMenuOpen(false)}
                className="micro inline-flex items-center justify-center rounded-full bg-foreground px-5 py-3 text-background"
              >
                Sign in
              </Link>
            )}
            <div className="mt-auto flex items-center justify-between gap-3 px-2 pt-2">
              <div className="copy-sm flex items-center gap-3 text-muted-foreground">
                {FOOTER_SUPPORT.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className="transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <SocialLinks />
            </div>
          </nav>
        </div>
      ) : null}

      {/* Opened from the mobile menu, rendered outside it so the menu's focus trap can't fight it. */}
      <FeedbackDialog trigger={null} open={feedbackOpen} onOpenChange={setFeedbackOpen} />
      <FirstRun />
      <ConfirmDelete
        title="Log out of Drapr?"
        description="Your wardrobe stays in your account. Sign back in any time."
        actionLabel="Log out"
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onConfirm={() => void signOut()}
      />

      {/* Phones: a floating pill tab bar. Inactive tabs are icons; the active one
          sits in a dark pill with its label, and the pill glides between tabs. */}
      {showTabBar ? (
        <nav
          aria-label="Main"
          className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 rounded-full bg-card/90 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_18px_40px_-12px_rgb(0_0_0/0.28)] ring-1 ring-border/60 backdrop-blur-xl md:hidden"
        >
          <ul className="relative grid h-[4.25rem] grid-cols-5 p-1.5">
            {NAV.some((item) => isActive(item, pathname, view)) ? (
              <li
                aria-hidden
                className="pointer-events-none absolute inset-y-1.5 left-1.5 rounded-full bg-foreground transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{
                  width: `calc((100% - 0.75rem) / ${NAV.length})`,
                  transform: `translateX(${NAV.findIndex((item) => isActive(item, pathname, view)) * 100}%)`,
                }}
              />
            ) : null}
            {NAV.map((item) => {
              const active = isActive(item, pathname, view);
              const Icon = item.icon;
              return (
                <li key={item.label} className="relative">
                  <Link
                    to={item.to}
                    search={"view" in item ? { view: item.view } : {}}
                    // Live animation: a page transition would animate the bar from snapshots.
                    viewTransition={false}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.label}
                    data-tour={tourTag(item.label)}
                    className={`flex h-full flex-col items-center justify-center gap-1 rounded-full transition-colors duration-300 ${
                      active ? "text-background" : "text-muted-foreground active:text-foreground"
                    }`}
                  >
                    <Icon
                      className="h-5 w-5 transition-transform duration-300 ease-out motion-reduce:transition-none"
                      strokeWidth={active ? 2.2 : 1.8}
                      style={{ transform: active ? "translateY(0)" : "translateY(5px)" }}
                      aria-hidden="true"
                    />
                    <span
                      aria-hidden
                      className={`text-[9px] font-semibold uppercase tracking-wider transition-opacity duration-300 ${
                        active ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 outline-none">
        {/* Keyed by path so each new page fades in; search changes keep state. */}
        <div key={pathname} className="page-in">
          {children}
        </div>
      </main>

      {showFooter ? (
        <footer className="relative mt-16 overflow-hidden border-t border-border sm:mt-24">
          <span
            aria-hidden
            className="cut-circle -left-40 top-24 size-[32rem] sm:-left-32 sm:size-[42rem]"
          />
          <span
            aria-hidden
            className="cut-circle -bottom-56 -right-32 size-[26rem] sm:size-[34rem]"
          />
          <div
            className={`relative flex items-center border-b border-border ${tickerPaused ? "marquee-paused" : ""}`}
          >
            <div aria-hidden className="min-w-0 flex-1 overflow-hidden py-3">
              <div className="marquee-track micro relative text-muted-foreground">
                {Array.from({ length: 2 }).map((_, i) => (
                  <span key={i} className="flex shrink-0">
                    {MARQUEE.map((line, j) => (
                      <span key={`${i}-${j}`} className="flex items-center px-4 sm:px-6">
                        {line.split(" ").map((word, k) => (
                          <span key={`${i}-${j}-${k}`} className="flex items-center">
                            {k > 0 ? (
                              <span className="mx-1.5 inline-flex items-center justify-center text-accent">
                                <span className="block h-1 w-1 rounded-full bg-current" />
                              </span>
                            ) : null}
                            {word}
                          </span>
                        ))}
                        <span className="ml-3 text-accent">·</span>
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTickerPaused((paused) => !paused)}
              aria-label={tickerPaused ? "Play the scrolling ticker" : "Pause the scrolling ticker"}
              className="shrink-0 border-l border-border px-3 py-3 text-muted-foreground transition-colors hover:text-foreground"
            >
              {tickerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            </button>
          </div>
          <div className="relative mx-auto w-full max-w-[1600px] px-4 py-10 text-center sm:px-8 sm:py-16 sm:text-left">
            <div className="grid grid-cols-3 gap-x-4 gap-y-10 sm:gap-12 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:gap-16">
              <div className="col-span-3 mx-auto min-w-0 max-w-sm sm:mx-0 sm:max-w-none lg:col-span-1">
                <p className="display text-display-sm leading-[0.95]">
                  Your whole wardrobe<span className="text-accent">,</span>
                  <br />
                  one tap away<span className="text-accent">.</span>
                </p>
                {account?.signedIn ? (
                  <p className="copy mt-5 max-w-sm text-muted-foreground">
                    Synced. Your closet follows you to any device you sign in on.
                  </p>
                ) : (
                  <div className="mt-5 max-w-sm">
                    <p className="copy text-muted-foreground">
                      This closet only lives in this browser. Clear the browser and it's gone.
                    </p>
                    <p className="copy mt-2 text-foreground">
                      Sign in to keep it.
                    </p>
                    <Link
                      to="/auth"
                      className="ink-fill micro mt-4 inline-flex items-center gap-2 border border-foreground px-4 py-2"
                    >
                      Create an account
                      <ArrowUpRight className="arrow-nudge size-3.5" />
                    </Link>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <p className="micro text-muted-foreground">Product</p>
                <ul className="mt-4 space-y-2">
                  {[...NAV, ...FOOTER_PRODUCT].map((item) => (
                    <li key={item.label}>
                      <Link
                        to={item.to}
                        search={"view" in item ? { view: item.view } : {}}
                        className="micro nav-underline relative inline-block"
                      >
                        <RollText text={item.label} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="min-w-0">
                <p className="micro text-muted-foreground">Company</p>
                <ul className="mt-4 space-y-2">
                  <li>
                    <a
                      href={STUDIO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="micro nav-underline relative inline-flex items-center gap-1"
                    >
                      <RollText text="VXMZ Studio" />
                      <ArrowUpRight className="size-3" aria-hidden="true" />
                    </a>
                  </li>
                </ul>
              </div>

              <div className="min-w-0">
                <p className="micro text-muted-foreground">Support</p>
                <ul className="mt-4 space-y-2">
                  <li>
                    <FeedbackDialog
                      trigger={
                        <button type="button" className="micro nav-underline relative inline-block">
                          <RollText text="Feedback" />
                        </button>
                      }
                    />
                  </li>
                  {FOOTER_SUPPORT.map((item) => (
                    <li key={item.to}>
                      <Link to={item.to} className="micro nav-underline relative inline-block">
                        <RollText text={item.label} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </footer>
      ) : null}
      {showFooter ? (
        <>
          <vxmz-signature product="Drapr" accent="#d7f23a" icon="/favicon.png" />
          <script src="https://thevxmzstudio.vercel.app/kit/signature.js" async />
        </>
      ) : null}
    </div>
  );
}
