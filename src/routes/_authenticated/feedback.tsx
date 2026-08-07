import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FEEDBACK_KINDS, adminStatusQuery, adminUsageQuery, pretty } from "@/lib/queries";
import { getFeedbackList } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/feedback")({
  head: () => ({
    meta: [
      { title: "Feedback inbox — Drapr" },
      {
        name: "description",
        content: "Admin-only inbox for reviewing and searching feedback submitted through Drapr.",
      },
      { property: "og:title", content: "Feedback inbox — Drapr" },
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

  const usage = useQuery({ ...adminUsageQuery, enabled: isAdmin });

  if (checking) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 md:px-8">
        <Skeleton className="h-10 w-64 rounded-none" />
        <Skeleton className="mt-4 h-4 w-80 rounded-none" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-20 sm:px-6 md:px-8">
        <h1 className="display text-display-md leading-none tracking-tight">Restricted</h1>
        <p className="copy-sm mt-4 max-w-prose text-muted-foreground">
          The feedback inbox is available to Drapr administrators only.
        </p>
      </div>
    );
  }

  const items = data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6 md:px-8 md:py-14">
      <header className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">Admin</p>
        <h1 className="display mt-2 text-display-lg leading-none tracking-tight">
          Feedback inbox
        </h1>
        <p className="copy-sm mt-3 max-w-prose text-muted-foreground">
          Everything submitted through the in-app feedback form, newest first.
        </p>
      </header>

      <section className="mt-8">
        <h2 className="micro border-b border-border pb-3">Usage dashboard</h2>
        {usage.isPending ? (
          <div className="mt-5 grid grid-cols-2 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="-ml-px -mt-px border border-border p-4">
                <Skeleton className="h-3 w-24 rounded-none" />
                <Skeleton className="mt-3 h-7 w-16 rounded-none" />
              </div>
            ))}
          </div>
        ) : usage.error ? (
          <p className="copy-sm mt-4 text-destructive">{(usage.error as Error).message}</p>
        ) : usage.data ? (
          <>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-4">
              {[
                { label: "Renders (all time)", value: usage.data.totalRenders },
                { label: "Renders (30 days)", value: usage.data.rendersLast30Days },
                { label: "Succeeded", value: usage.data.succeeded },
                { label: "Failed", value: usage.data.failed },
                { label: "Garments", value: usage.data.taggedGarments },
                { label: "Closets", value: usage.data.closets },
                { label: "Feedback", value: usage.data.feedbackCount },
                {
                  label: "Success rate",
                  value: usage.data.totalRenders
                    ? `${Math.round((usage.data.succeeded / usage.data.totalRenders) * 100)}%`
                    : "—",
                },
              ].map((stat) => (
                <div key={stat.label} className="-ml-px -mt-px border border-border p-4">
                  <p className="micro text-muted-foreground">{stat.label}</p>
                  <p className="display mt-2 text-display-sm leading-none">{stat.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {usage.data.byEngine.map((row) => (
                <span key={row.engine} className="micro border border-border px-3 py-2">
                  {pretty(row.engine)} · {row.count}
                </span>
              ))}
            </div>
            <p className="micro mt-4 text-muted-foreground">
              Provider credit balances (OpenAI, Google AI, Lovable) are not exposed to apps — check
              them in each provider console. These counters track every render Drapr has spent.
            </p>
          </>
        ) : null}
      </section>

      <h2 className="micro mt-12 border-b border-border pb-3">Feedback</h2>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search message, email or page…"
          aria-label="Search feedback"
          className="rounded-none sm:max-w-sm"
        />
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_KINDS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setKind(option)}
              className={`micro border px-3 py-2 transition-colors ${
                kind === option
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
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
        <div className="mt-8 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-none" />
          ))}
        </div>
      ) : null}

      <ul className="mt-8 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="border border-border p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="micro border border-foreground px-2 py-1">{pretty(item.kind)}</span>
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
