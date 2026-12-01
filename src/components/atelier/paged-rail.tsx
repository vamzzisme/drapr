import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { IconAction } from "@/components/atelier/icon-action";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * A single- or double-row rail with paging controls, so long collections never
 * turn a page into an endless scroll. Column counts mirror the fitting room.
 *
 * Phones get a sideways-scrolling row instead (two rows for a two-row rail).
 * Tiles are sized so the next one peeks in at the edge, which is how people
 * can tell the row scrolls.
 */

/** Tile width on phones: two-up rails show 2 and a bit; one-up rails 1 and a bit. */
const MOBILE_TILE: Record<number, string> = { 1: "auto-cols-[82%]", 2: "auto-cols-[44%]", 3: "auto-cols-[30%]" };
const MOBILE_ROWS: Record<number, string> = { 1: "grid-rows-1", 2: "grid-rows-2" };
export function PagedRail<T>({
  items,
  rows = 1,
  mobileCols = 2,
  desktopCols = 5,
  title,
  action,
  className,
  gridClassName,
  renderItem,
  keyFor,
}: {
  items: T[];
  rows?: number;
  mobileCols?: number;
  desktopCols?: number;
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  gridClassName: string;
  renderItem: (item: T, index: number) => ReactNode;
  keyFor: (item: T, index: number) => string;
}) {
  const isMobile = useIsMobile();
  const pageSize = Math.max(1, (isMobile ? mobileCols : desktopCols) * rows);
  const [page, setPage] = useState(0);

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = isMobile
    ? items
    : items.slice(safePage * pageSize, safePage * pageSize + pageSize);

  useEffect(() => {
    if (page > pageCount - 1) setPage(0);
  }, [page, pageCount]);

  const pager =
    !isMobile && pageCount > 1 ? (
      <div className="flex shrink-0 items-center gap-3">
        <span className="micro text-muted-foreground">
          {safePage + 1} / {pageCount}
        </span>
        <IconAction tip="Previous" onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}>
          <ChevronLeft className="h-3.5 w-3.5" />
        </IconAction>
        <IconAction tip="Next" onClick={() => setPage((p) => (p + 1) % pageCount)}>
          <ChevronRight className="h-3.5 w-3.5" />
        </IconAction>
      </div>
    ) : null;

  return (
    <div className={className}>
      {title || action || pager ? (
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          {title}
          <div className="flex items-center gap-4">
            {action}
            {pager}
          </div>
        </div>
      ) : null}
      {isMobile ? (
        <div className="-mx-4 mt-4 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] snap-x snap-mandatory scroll-px-4">
          <div
            className={`grid grid-flow-col ${MOBILE_ROWS[Math.min(rows, 2)] ?? "grid-rows-1"} ${MOBILE_TILE[mobileCols] ?? "auto-cols-[44%]"} gap-3`}
          >
            {visible.map((item, index) => (
              // Tiles were styled as cells of the desktop grid: links need block
              // layout here, and grid-only offsets and fixed widths are reset.
              <div
                key={keyFor(item, index)}
                className="flex min-w-0 snap-start [&>*]:!m-0 [&>*]:!w-full [&>*]:flex-1"
              >
                {renderItem(item, index)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={gridClassName}>
          {visible.map((item, index) => (
            <div key={keyFor(item, index)} className="contents">
              {renderItem(item, index)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
