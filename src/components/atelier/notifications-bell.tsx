import { Link } from "@tanstack/react-router";
import { Bell, Copy, Sparkles, Tag, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PillTrack } from "@/components/atelier/pill-track";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  NOTICES,
  clearNotices,
  clearedNotices,
  markNoticesSeen,
  seenNotices,
  type Notice,
} from "@/lib/notifications";

type Filter = "all" | "update" | "offer";

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Header bell: what's new in Drapr and any offers, with a dot for unread ones. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [cleared, setCleared] = useState<Set<string>>(new Set());

  useEffect(() => {
    const seen = seenNotices();
    const gone = clearedNotices();
    setCleared(gone);
    setUnread(NOTICES.filter((notice) => !seen.has(notice.id) && !gone.has(notice.id)).length);
  }, []);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next && unread) {
      markNoticesSeen();
      setUnread(0);
    }
  }

  const shown = NOTICES.filter(
    (notice) => !cleared.has(notice.id) && (filter === "all" || notice.kind === filter),
  );

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-tour="notifications"
          aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
          className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] transition-transform active:scale-95 md:h-10 md:w-10"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unread ? (
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-card" />
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(23rem,calc(100vw-2rem))] rounded-[1.5rem] border-0 p-2 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.45)]"
      >
        <div className="flex items-center justify-between gap-3 px-2 pb-2 pt-1">
          <p className="display text-display-xs">Updates</p>
          {shown.length ? (
            <button
              type="button"
              onClick={() => setCleared(clearNotices(shown.map((notice) => notice.id)))}
              className="micro rounded-full px-3 py-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              Clear all
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto px-1 pb-2 [scrollbar-width:none]">
          <PillTrack
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "update", label: "What's new" },
              { value: "offer", label: "Offers" },
            ]}
          />
        </div>
        <div className="max-h-[min(26rem,60vh)] space-y-1.5 overflow-y-auto">
          {shown.length ? (
            shown.map((notice) => (
              <Row
                key={notice.id}
                notice={notice}
                onGo={() => setOpen(false)}
                onClear={() => setCleared(clearNotices([notice.id]))}
              />
            ))
          ) : (
            <p className="copy-sm rounded-2xl bg-secondary px-4 py-6 text-center text-muted-foreground">
              {filter === "offer" ? "Offers and coupons will show up here." : "You're all caught up."}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Row({ notice, onGo, onClear }: { notice: Notice; onGo: () => void; onClear: () => void }) {
  const Icon = notice.kind === "offer" ? Tag : Sparkles;
  const body = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="ui-label font-semibold">{notice.title}</span>
          <span className="copy-sm shrink-0 pr-7 text-muted-foreground">{day(notice.date)}</span>
        </span>
        <span className="copy-sm mt-0.5 block text-muted-foreground">{notice.body}</span>
      </span>
    </>
  );
  const box = "flex w-full items-start gap-3 rounded-2xl bg-card p-3 text-left transition-colors hover:bg-secondary";

  return (
    <div className="relative animate-in fade-in duration-200">
      <button
        type="button"
        onClick={onClear}
        aria-label={`Clear "${notice.title}"`}
        className="absolute right-2 top-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {notice.to ? (
        <Link to={notice.to} search={notice.view ? { view: notice.view } : {}} onClick={onGo} className={box}>
          {body}
        </Link>
      ) : (
        <div className={box}>{body}</div>
      )}
      {notice.code ? (
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard
              .writeText(notice.code!)
              .then(() => toast.success(`Copied ${notice.code}`))
              .catch(() => toast.error("Couldn't copy the code"))
          }
          className="micro mx-3 -mt-1 mb-1 inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 text-background"
        >
          <Copy className="h-3 w-3" aria-hidden="true" /> {notice.code}
        </button>
      ) : null}
    </div>
  );
}
