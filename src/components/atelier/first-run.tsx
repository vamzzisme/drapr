import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, MessageCircle, Shirt, Sparkles } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { accountQuery } from "@/lib/queries";
import { saveAccountProfile } from "@/lib/wardrobe.functions";

const ONBOARDED_KEY = "drapr.onboarded";
const TOUR_KEY = "drapr.tour-done";
const TOUR_EVENT = "drapr:tour";
/** The tour's marker colour. Blue on purpose: it must not read as part of the lime brand. */
const BLUE = "oklch(0.6 0.2 258)";

const flag = (key: string) => {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return true;
  }
};
const setFlag = (key: string) => {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage blocked: it may show again next visit.
  }
};

/** Replays the walkthrough (from the menu). */
export function startTour() {
  window.dispatchEvent(new Event(TOUR_EVENT));
}

/**
 * First visit after sign-in: a few questions for brand-new profiles, then a
 * walkthrough that points blue markers at the main buttons. Each runs once per
 * device; the tour can be replayed from the menu.
 */
export function FirstRun() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: account } = useQuery(accountQuery);
  const [asking, setAsking] = useState(false);
  const [touring, setTouring] = useState(false);

  // Only inside the app, where the tab bar and header buttons exist.
  const inApp = Boolean(account?.signedIn) && !["/", "/auth"].includes(pathname) && !pathname.startsWith("/look/");

  useEffect(() => {
    const replay = () => setTouring(true);
    window.addEventListener(TOUR_EVENT, replay);
    return () => window.removeEventListener(TOUR_EVENT, replay);
  }, []);

  useEffect(() => {
    if (!inApp || !account?.profile || asking || touring) return;
    const p = account.profile;
    // A brand-new profile: nothing filled in yet.
    const fresh = !p.displayName && p.dressesAs === "any" && p.heightCm == null && !p.preferredSize;
    if (fresh && !flag(ONBOARDED_KEY)) {
      setAsking(true);
      return;
    }
    if (flag(TOUR_KEY)) return;
    const timer = window.setTimeout(() => setTouring(true), 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inApp, account?.profile]);

  return (
    <>
      {asking ? (
        <Onboarding
          onDone={() => {
            setFlag(ONBOARDED_KEY);
            setAsking(false);
            window.setTimeout(() => setTouring(true), 700);
          }}
        />
      ) : null}
      {touring ? (
        <Tour
          onDone={() => {
            setFlag(TOUR_KEY);
            setTouring(false);
          }}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */

const CUTS = [
  { value: "men", label: "Menswear" },
  { value: "women", label: "Womenswear" },
  { value: "any", label: "Both" },
] as const;
const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const FIRST = [
  { to: "/wardrobe", label: "Add my clothes", note: "Snap a photo or paste a shop link", icon: Shirt },
  { to: "/try-on", label: "Try something on", note: "Drape pieces on a photo of you", icon: Sparkles },
  { to: "/stylist", label: "Ask the stylist", note: "What to wear, what goes with what", icon: MessageCircle },
] as const;

function Onboarding({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: account } = useQuery(accountQuery);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [cut, setCut] = useState<"men" | "women" | "any">(account?.profile?.dressesAs ?? "any");
  const [height, setHeight] = useState("");
  const [size, setSize] = useState("");

  const save = useMutation({
    mutationFn: () => {
      const p = account?.profile;
      // The save replaces the whole profile, so carry the rest over unchanged.
      return saveAccountProfile({
        data: {
          displayName: name.trim() || p?.displayName || null,
          avatarUrl: p?.avatarUrl ?? null,
          heightCm: height ? Number(height) : (p?.heightCm ?? null),
          weightKg: p?.weightKg ?? null,
          chestCm: p?.chestCm ?? null,
          waistCm: p?.waistCm ?? null,
          hipsCm: p?.hipsCm ?? null,
          shoeSize: p?.shoeSize ?? null,
          preferredSize: size || p?.preferredSize || null,
          dressesAs: cut,
        },
      });
    },
    onSuccess: (next) => queryClient.setQueryData(accountQuery.queryKey, next),
    onError: (error: Error) => toast.error(error.message),
  });

  /** Answers are saved only when they finish; Skip or closing saves nothing. */
  function finish(to?: (typeof FIRST)[number]["to"]) {
    if (to) {
      save.mutate();
      void navigate({ to });
    }
    onDone();
  }

  const steps = [
    {
      title: "Welcome to Drapr.",
      note: "Three quick questions so the stylist knows you. You can change them later in Settings.",
      body: (
        <label className="block">
          <span className="copy-sm text-muted-foreground">What should we call you?</span>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && setStep(1)}
            maxLength={80}
            placeholder="Your name"
            className="copy mt-1.5 w-full rounded-2xl bg-secondary px-4 py-3.5 outline-none focus:ring-2 focus:ring-foreground"
          />
        </label>
      ),
    },
    {
      title: "Which cuts do you wear?",
      note: "Try on hides pieces cut for the other side, and the stylist plans around it.",
      body: (
        <div className="grid gap-2">
          {CUTS.map((option) => (
            <Choice key={option.value} active={cut === option.value} onClick={() => setCut(option.value)}>
              {option.label}
            </Choice>
          ))}
        </div>
      ),
    },
    {
      title: "Your size",
      note: "Optional. It helps the stylist suggest the right fit to buy.",
      body: (
        <div className="space-y-4">
          <label className="block">
            <span className="copy-sm text-muted-foreground">Height (cm)</span>
            <input
              inputMode="numeric"
              value={height}
              onChange={(event) => setHeight(event.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder="175"
              className="copy mt-1.5 w-full rounded-2xl bg-secondary px-4 py-3.5 outline-none focus:ring-2 focus:ring-foreground"
            />
          </label>
          <div>
            <span className="copy-sm text-muted-foreground">Usual size</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {SIZES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSize(size === option ? "" : option)}
                  className={`ui-label rounded-full px-4 py-2 transition-colors ${
                    size === option ? "bg-foreground text-background" : "bg-secondary"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "What first?",
      note: "Pick one to start. A short tour shows you around after.",
      body: (
        <div className="grid gap-2">
          {FIRST.map(({ to, label, note, icon: Icon }) => (
            <button
              key={to}
              type="button"
              onClick={() => finish(to)}
              className="flex items-center gap-3 rounded-2xl bg-secondary p-3 text-left transition-colors hover:bg-sand"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="ui-label block font-semibold">{label}</span>
                <span className="copy-sm block text-muted-foreground">{note}</span>
              </span>
              <ArrowRight className="h-4 w-4 opacity-50" aria-hidden="true" />
            </button>
          ))}
        </div>
      ),
    },
  ];
  const current = steps[step]!;
  const last = step === steps.length - 1;

  return (
    <Dialog open onOpenChange={(open) => !open && finish()}>
      <DialogContent className="max-w-sm gap-5" onInteractOutside={(event) => event.preventDefault()}>
        <div className="flex gap-1.5" aria-hidden>
          {steps.map((_, index) => (
            <span
              key={index}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${index <= step ? "bg-foreground" : "bg-secondary"}`}
            />
          ))}
        </div>
        <div>
          <DialogTitle className="display text-display-xs">{current.title}</DialogTitle>
          <DialogDescription className="copy-sm mt-1.5 text-muted-foreground">{current.note}</DialogDescription>
        </div>
        {current.body}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (step ? setStep(step - 1) : finish())}
            className="micro rounded-full px-4 py-2.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            {step ? "Back" : "Skip"}
          </button>
          {last ? null : (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="micro inline-flex items-center gap-1.5 rounded-full bg-foreground px-5 py-2.5 text-background"
            >
              Next <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`ui-label rounded-2xl px-4 py-3.5 text-left font-semibold transition-colors ${
        active ? "bg-foreground text-background" : "bg-secondary hover:bg-sand"
      }`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */

const STOPS = [
  { target: "wardrobe", title: "Your wardrobe", body: "Add your clothes here. Snap a photo or paste a shop link." },
  { target: "try-on", title: "Try on", body: "Pick pieces and drape them on a photo of you." },
  {
    target: "results",
    title: "Results",
    body: "Every look you drape is kept here. Compare two and see which one the stylist picks.",
  },
  { target: "stylist", title: "Your stylist", body: "Ask what to wear, rate an outfit, or read your colour notes." },
  { target: "notifications", title: "Updates", body: "New features and offers land here." },
];

/** The visible element for a tour stop (the phone tab bar and desktop nav both carry the tag). */
function find(target: string): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }) ?? null
  );
}

function Tour({ onDone }: { onDone: () => void }) {
  const [stops] = useState(() => STOPS.filter((stop) => find(stop.target)));
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const stop = stops[index];

  const measure = useCallback(() => {
    const el = stop && find(stop.target);
    setBox(el ? el.getBoundingClientRect() : null);
  }, [stop]);

  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  useEffect(() => {
    if (!stops.length) onDone();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onDone();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stops.length, onDone]);

  if (!stop || !box) return null;

  const pad = 6;
  const below = box.top < window.innerHeight / 2;
  const cardW = Math.min(300, window.innerWidth - 32);
  const left = Math.min(Math.max(16, box.left + box.width / 2 - cardW / 2), window.innerWidth - cardW - 16);
  const last = index === stops.length - 1;

  return (
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="How Drapr works">
      {/* Spotlight: the ring around the button dims everything else. */}
      <div
        className="pointer-events-none absolute rounded-full transition-all duration-300 ease-out"
        style={{
          left: box.left - pad,
          top: box.top - pad,
          width: box.width + pad * 2,
          height: box.height + pad * 2,
          boxShadow: `0 0 0 2px ${BLUE}, 0 0 0 9999px rgb(0 0 0 / 0.5)`,
        }}
      />
      {/* The blue marker */}
      <span
        aria-hidden
        className="pointer-events-none absolute flex h-4 w-4 transition-all duration-300 ease-out"
        style={{ left: box.right - 4, top: box.top - 10 }}
      >
        <span className="absolute inset-0 animate-ping rounded-full opacity-70" style={{ background: BLUE }} />
        <span className="relative h-4 w-4 rounded-full ring-2 ring-white" style={{ background: BLUE }} />
      </span>
      <div
        key={stop.target}
        className="absolute rounded-[1.5rem] bg-background p-4 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] animate-in fade-in zoom-in-95 duration-200"
        style={{
          left,
          width: cardW,
          ...(below ? { top: box.bottom + pad + 14 } : { bottom: window.innerHeight - box.top + pad + 14 }),
        }}
      >
        <p className="micro" style={{ color: BLUE }}>
          {index + 1} of {stops.length}
        </p>
        <p className="display mt-1 text-display-xs">{stop.title}</p>
        <p className="copy-sm mt-1 text-muted-foreground">{stop.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onDone}
            className="micro rounded-full px-3 py-2 text-muted-foreground transition-colors hover:text-foreground"
          >
            Skip tour
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => (last ? onDone() : setIndex(index + 1))}
            className="micro rounded-full px-5 py-2.5 text-white"
            style={{ background: BLUE }}
          >
            {last ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
