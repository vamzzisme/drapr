import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { softPanel } from "@/components/atelier/page-top";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FEEDBACK_KINDS, adminStatusQuery, ownerBoardQuery, pretty } from "@/lib/queries";
import type { OwnerBoard } from "@/lib/admin.server";
import { getFeedbackList } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/feedback")({
  head: () => ({
    meta: [
      { title: "Owner board · Drapr" },
      {
        name: "description",
        content: "Owner-only board: how Drapr is used, engine health and feedback.",
      },
      { property: "og:title", content: "Owner board · Drapr" },
      { property: "og:description", content: "Review submitted Drapr feedback." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FeedbackAdminPage,
});

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function FeedbackAdminPage() {
  const { data: adminStatus, isPending: checking } = useQuery(adminStatusQuery);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [kind, setKind] = useState<string>("all");

  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), 250);
    return () => clearTimeout(id);
  }, [search]);

  const isAdmin = adminStatus?.isAdmin === true;

  const { data, isPending, error } = useQuery({
    queryKey: ["feedback-list", debounced, kind],
    queryFn: () => getFeedbackList({ data: { search: debounced || null, kind } }),
    enabled: isAdmin,
  });

  const board = useQuery({ ...ownerBoardQuery, enabled: isAdmin, refetchInterval: 60_000 });

  if (checking) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 md:px-8">
        <Skeleton className="h-10 w-64 " />
        <Skeleton className="mt-4 h-4 w-80 " />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-20 sm:px-6 md:px-8">
        <h1 className="display text-display-md leading-none tracking-tight">Restricted</h1>
        <p className="copy-sm mt-4 max-w-prose text-muted-foreground">
          The owner board is available to Drapr administrators only.
        </p>
      </div>
    );
  }

  const items = data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-12 pt-6 sm:px-8 sm:pt-10">
      <header>
        <h1 className="display text-display-md leading-none">Owner board</h1>
        <p className="copy-sm mt-2 max-w-prose text-muted-foreground">
          How Drapr is being used. Counts and account names, no emails or photos. Updates every minute.
        </p>
      </header>

      {board.isPending ? (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className={`${softPanel} p-4`}>
              <Skeleton className="h-3 w-24 " />
              <Skeleton className="mt-3 h-7 w-16 " />
            </div>
          ))}
        </div>
      ) : board.error ? (
        <p className="copy-sm mt-6 text-destructive">{(board.error as Error).message}</p>
      ) : board.data ? (
        <Board data={board.data} />
      ) : null}

      <h2 className="display mt-10 text-display-xs">Feedback</h2>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search message, email or page…"
          aria-label="Search feedback"
          className="rounded-full sm:max-w-sm"
        />
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_KINDS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setKind(option)}
              className={`micro rounded-full px-3.5 py-2 transition-colors ${
                kind === option
                  ? "bg-foreground text-background"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {pretty(option)}
            </button>
          ))}
        </div>
        <span className="micro text-muted-foreground sm:ml-auto">
          {isPending ? "Loading…" : `${items.length} of ${data?.total ?? 0}`}
        </span>
      </div>

      {error ? (
        <p className="copy-sm mt-8 text-destructive">{(error as Error).message}</p>
      ) : null}

      {isPending ? (
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-[1.75rem]" />
          ))}
        </div>
      ) : null}

      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className={`${softPanel} p-5`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="micro rounded-full bg-secondary px-2.5 py-1">{pretty(item.kind)}</span>
              <span className="micro text-muted-foreground">{formatDate(item.createdAt)}</span>
              {item.pagePath ? (
                <span className="micro text-muted-foreground">{item.pagePath}</span>
              ) : null}
            </div>
            <p className="copy-sm mt-3 whitespace-pre-wrap">{item.message}</p>
            <p className="micro mt-3 text-muted-foreground">
              {item.email ?? "no email"}
              {item.userId ? " · signed in" : " · guest"}
            </p>
          </li>
        ))}
      </ul>

      {!isPending && items.length === 0 && !error ? (
        <p className="copy-sm mt-8 text-muted-foreground">No feedback matches this filter yet.</p>
      ) : null}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className={`${softPanel} p-4`}>
      <p className="micro text-muted-foreground">{label}</p>
      <p className="display mt-2 text-display-sm leading-none">{value}</p>
      {note ? <p className="micro mt-2 text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function ago(value: string | null): string {
  if (!value) return "never";
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

function Board({ data }: { data: OwnerBoard }) {
  const { people, renders30d, wardrobe, cloudflare } = data;
  const peak = Math.max(1, ...data.daily.map((day) => Math.max(day.activeClosets, day.renders, day.pieces)));
  const used = cloudflare.ok ? cloudflare.neuronsToday : 0;
  const share = Math.min(100, Math.round((used / 10_000) * 100));

  return (
    <div className="mt-6 space-y-8">
      <section>
        <h2 className="display text-display-xs">People</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Accounts" value={people.accounts} note={`+${people.newAccounts7d} this week, +${people.newAccounts30d} in 30 days`} />
          <Stat label="Active accounts (7 days)" value={people.activeAccounts7d} note={`${people.activeAccounts30d} in 30 days`} />
          <Stat label="Guest closets" value={people.guestClosets} note={`${people.activeGuests7d} active this week`} />
          <Stat label="Stylist messages (7 days)" value={data.stylistMessages7d} />
        </div>
      </section>

      <section>
        <h2 className="display text-display-xs">Last 14 days</h2>
        <div className={`${softPanel} mt-3 overflow-x-auto px-5 py-3`}>
          <table className="w-full min-w-[480px] text-left">
            <thead>
              <tr className="micro text-muted-foreground">
                <th className="py-2 pr-4 font-normal">Day</th>
                <th className="py-2 pr-4 font-normal">Active closets</th>
                <th className="py-2 pr-4 font-normal">Try-ons (failed)</th>
                <th className="py-2 font-normal">Pieces added</th>
              </tr>
            </thead>
            <tbody>
              {[...data.daily].reverse().map((day) => (
                <tr key={day.day} className="copy-sm border-t border-border">
                  <td className="py-2 pr-4 tabular-nums">{day.day.slice(5)}</td>
                  {[day.activeClosets, day.renders, day.pieces].map((value, index) => (
                    <td key={index} className="py-2 pr-4">
                      <span className="flex items-center gap-2 tabular-nums">
                        <span
                          className="inline-block h-2 rounded-full bg-foreground"
                          style={{ width: `${Math.round((value / peak) * 80)}px` }}
                          aria-hidden="true"
                        />
                        {value}
                        {index === 1 && day.failed ? (
                          <span className="text-destructive">({day.failed})</span>
                        ) : null}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="display text-display-xs">Try-ons (30 days)</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Try-ons" value={renders30d.total} />
          <Stat
            label="Success rate"
            value={renders30d.total ? `${Math.round((renders30d.succeeded / renders30d.total) * 100)}%` : "-"}
            note={`${renders30d.failed} failed`}
          />
          <Stat label="Typical time" value={renders30d.medianSeconds == null ? "-" : `${renders30d.medianSeconds}s`} note="median, successful" />
          <Stat label="Pieces" value={wardrobe.pieces} note={`${wardrobe.owned} owned, ${wardrobe.wishlist} wishlist, +${wardrobe.added7d} this week`} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.byEngine30d.map((row) => (
            <span key={row.engine} className="micro rounded-full bg-secondary px-3 py-2">
              {pretty(row.engine)} · {row.count}
            </span>
          ))}
        </div>
        {data.topRetailers.length ? (
          <>
            <p className="micro mt-6 text-muted-foreground">Imported from</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {data.topRetailers.map((row) => (
                <span key={row.retailer} className="micro rounded-full bg-secondary px-3 py-2">
                  {row.retailer} · {row.count}
                </span>
              ))}
            </div>
          </>
        ) : null}
      </section>

      <section>
        <h2 className="display text-display-xs">Cloudflare free allowance (today, UTC)</h2>
        {cloudflare.ok ? (
          <div className={`${softPanel} mt-3 p-5`}>
            <div className="flex items-baseline justify-between gap-4">
              <p className="display text-display-sm leading-none">{used.toLocaleString()}</p>
              <p className="micro text-muted-foreground">of 10,000 neurons · {share}%</p>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={10000} aria-valuenow={used} aria-label="Cloudflare neurons used today">
              <div className={share >= 80 ? "h-2 bg-destructive" : "h-2 bg-foreground"} style={{ width: `${share}%` }} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {cloudflare.byModel.map((row) => (
                <span key={row.model} className="micro rounded-full bg-secondary px-3 py-2">
                  {row.model} · {row.requests} calls · {row.neurons.toLocaleString()}
                </span>
              ))}
            </div>
            <p className="micro mt-4 text-muted-foreground">
              One try-on is about 120 neurons. Resets at 5:30 am IST.
            </p>
          </div>
        ) : (
          <p className="copy-sm mt-4 text-muted-foreground">{cloudflare.reason}</p>
        )}
      </section>

      <section>
        <h2 className="display text-display-xs">Accounts</h2>
        <div className={`${softPanel} mt-3 overflow-x-auto px-5 py-3`}>
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="micro text-muted-foreground">
                <th className="py-2 pr-4 font-normal">Account</th>
                <th className="py-2 pr-4 font-normal">Sign-in</th>
                <th className="py-2 pr-4 font-normal">Joined</th>
                <th className="py-2 pr-4 font-normal">Pieces</th>
                <th className="py-2 pr-4 font-normal">Try-ons (7 days)</th>
                <th className="py-2 font-normal">Last active</th>
              </tr>
            </thead>
            <tbody>
              {data.accounts.map((row) => (
                <tr key={row.code} className="copy-sm border-t border-border">
                  <td className="py-2 pr-4">
                    {row.name || "No name"} <span className="micro font-mono text-muted-foreground">{row.code}</span>
                  </td>
                  <td className="py-2 pr-4">{row.signIn}</td>
                  <td className="py-2 pr-4 tabular-nums">{row.joined.slice(0, 10)}</td>
                  <td className="py-2 pr-4 tabular-nums">{row.pieces}</td>
                  <td className="py-2 pr-4 tabular-nums">
                    {row.renders} ({row.renders7d})
                  </td>
                  <td className="py-2">{ago(row.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
