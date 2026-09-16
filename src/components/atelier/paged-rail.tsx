import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { IconAction } from "@/components/atelier/icon-action";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * A single- or double-row rail with paging controls, so long collections never
 * turn a page into an endless scroll. Column counts mirror the fitting room.
 *
 * Phones skip paging entirely: tapping arrows to walk a two-column page is
 * worse than the scrolling people already do everywhere else on a phone, so
 * the whole collection renders at once and the pager is dropped.
 */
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
      <div className={gridClassName}>
        {visible.map((item, index) => (
          <div key={keyFor(item, index)} className="contents">
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  );
}
