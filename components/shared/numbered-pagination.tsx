"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { pageRange, pageSlots } from "@/lib/pagination";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

/**
 * Numbered page bar: "1 to 25 of 132", page numbers with gaps, previous and
 * next, and an optional rows-per-page menu. Controlled: the parent owns the
 * page (often in the URL) and fetches it. Built on the shadcn pagination parts.
 */
export function NumberedPagination({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  pageSizeLabel,
  compact = false,
  totalCapped = false,
  className,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  /** Shows the rows-per-page menu when set. */
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  /** Label of the size menu; "Rows per page" by default. */
  pageSizeLabel?: string;
  /** Narrow places (a side rail, a dialog): only the current page between previous and next. */
  compact?: boolean;
  /** The total is a lower bound (the query stopped counting): shown as "200+". */
  totalCapped?: boolean;
  className?: string;
}) {
  const { t, f } = useI18n();
  const p = t.pagination;
  const isMobile = useIsMobile();
  const slots = pageSlots(page, totalPages, isMobile || compact ? 0 : 1);
  const { start, end } = pageRange(page, pageSize, total);
  const sizeId = React.useId();

  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        !compact && "sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <p aria-live="polite">
          {fmt(p.range, {
            start: f.number(start),
            end: f.number(end),
            total: totalCapped ? fmt(p.countCapped, { count: f.number(total) }) : f.number(total),
          })}
        </p>
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor={sizeId}>{pageSizeLabel ?? p.pageSize}</label>
            <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
              <SelectTrigger id={sizeId} className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <Pagination aria-label={p.label} className={cn("mx-0 w-auto justify-start", !compact && "sm:justify-end")}>
          <PaginationContent className="flex-wrap">
            <PaginationItem>
              <Button
                variant="ghost"
                className="h-9 gap-1 px-2.5"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                aria-label={p.previousPage}
              >
                <ChevronLeft aria-hidden />
                <span className={cn("hidden", !compact && "sm:inline")}>{p.previous}</span>
              </Button>
            </PaginationItem>
            {slots.map((slot, i) =>
              slot === "gap" ? (
                <PaginationItem key={`gap-${i}`}>
                  <span className="flex size-9 items-center justify-center text-muted-foreground">
                    <MoreHorizontal className="size-4" aria-hidden />
                    <span className="sr-only">{p.morePages}</span>
                  </span>
                </PaginationItem>
              ) : (
                <PaginationItem key={slot}>
                  <Button
                    variant={slot === page ? "outline" : "ghost"}
                    className="h-9 min-w-9 px-2 tabular-nums"
                    aria-current={slot === page ? "page" : undefined}
                    aria-label={fmt(p.page, { page: slot })}
                    onClick={() => slot !== page && onPageChange(slot)}
                  >
                    {f.number(slot)}
                  </Button>
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <Button
                variant="ghost"
                className="h-9 gap-1 px-2.5"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                aria-label={p.nextPage}
              >
                <span className={cn("hidden", !compact && "sm:inline")}>{p.next}</span>
                <ChevronRight aria-hidden />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}
