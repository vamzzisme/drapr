import { useQuery } from "@tanstack/react-query";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { COST, FREE_QUOTA_OUT } from "@/lib/allowance";
import { allowanceQuery } from "@/lib/queries";

/** A quiet strip under the header once the shared free quota is spent for the day. */
export function FreeQuotaBanner() {
  const { data } = useQuery(allowanceQuery);
  if (!data?.freeQuotaOut) return null;
  return (
    <p role="status" className="copy-sm bg-secondary px-4 py-2.5 text-center text-muted-foreground">
      {FREE_QUOTA_OUT}
    </p>
  );
}

/** Header pill: how many drapes are left today, with the day's use on tap. */
export function AllowanceMeter() {
  const { data } = useQuery(allowanceQuery);
  if (!data) return null;
  const share = Math.min(1, data.used / data.limit);
  const low = data.freeQuotaOut || (!data.unlimited && data.drapesLeft <= 1);
  const ring = 2 * Math.PI * 7;

  const rows = [
    { label: "Drapes", count: data.drapes, cost: COST.drape },
    { label: "Detailed drapes", count: data.specialDrapes, cost: COST.specialDrape },
    { label: "Tagging", count: data.tags, cost: COST.tag },
    { label: "Stylist messages", count: data.stylist, cost: COST.stylist },
    { label: "Completed pieces", count: data.completes, cost: COST.complete },
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${data.drapesLeft} drapes left today`}
          className="ui-label inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-card pl-2.5 pr-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] transition-transform active:scale-95 md:h-10"
        >
          <svg viewBox="0 0 18 18" className="h-[18px] w-[18px] -rotate-90" aria-hidden="true">
            <circle cx="9" cy="9" r="7" fill="none" strokeWidth="2.5" className="stroke-secondary" />
            <circle
              cx="9"
              cy="9"
              r="7"
              fill="none"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={ring}
              strokeDashoffset={ring * share}
              className={low ? "stroke-destructive" : "stroke-foreground"}
            />
          </svg>
          <span className="tabular-nums">
            {data.drapesLeft}
            <span className="hidden sm:inline"> {data.drapesLeft === 1 ? "drape" : "drapes"} left</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(20rem,calc(100vw-2rem))] rounded-[1.5rem] border-0 p-4 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.45)]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="display text-display-xs">Today</p>
          <p className="copy-sm tabular-nums text-muted-foreground">
            {data.used} of {data.limit} used
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
          <div
            className={`h-2 rounded-full ${low ? "bg-destructive" : "bg-foreground"}`}
            style={{ width: `${share * 100}%` }}
          />
        </div>
        <p className="copy-sm mt-3">
          {data.freeQuotaOut
            ? FREE_QUOTA_OUT
            : data.unlimited
            ? "You're the owner, so nothing is capped."
            : `About ${data.drapesLeft} ${data.drapesLeft === 1 ? "drape" : "drapes"} left today.`}
        </p>
        <ul className="mt-3 space-y-1.5">
          {rows.map((row) => (
            <li key={row.label} className="copy-sm flex justify-between gap-3 text-muted-foreground">
              <span>
                {row.label} <span className="tabular-nums">× {row.count}</span>
              </span>
              <span className="tabular-nums">{row.count * row.cost}</span>
            </li>
          ))}
        </ul>
        <p className="copy-sm mt-3 rounded-2xl bg-secondary px-3 py-2.5 text-muted-foreground">
          A drape uses {COST.drape}, a detailed one {COST.specialDrape}, each tag or stylist message 1. Resets at 5:30 am.
        </p>
      </PopoverContent>
    </Popover>
  );
}
