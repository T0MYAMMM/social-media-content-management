"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { useDroppable } from "@dnd-kit/core";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { BoardColumn } from "@/convex/lib/contentViews";
import { withId } from "@/components/templates/personal-brand/shared/store";
import { useMediaByIds } from "@/components/templates/personal-brand/shared/use-media-by-ids";
import type { ContentItem, Platform, Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/templates/_shared/ui/empty-state";
import { useCursorPages } from "@/hooks/use-cursor-pages";
import { useLastResult } from "@/hooks/use-list-params";
import { COLUMN_SEARCH_MAX, COLUMN_STEP, canLoadMoreMatches, nextLimit } from "@/lib/column-cap";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { DraggableCard, ThumbsContext } from "./PipelineCard";
import { stageMark } from "./shared";

export type ColumnCount = { count: number; capped: boolean };

/**
 * A column's cards: cursor pages of COLUMN_STEP while browsing (every card is
 * reachable), or the best matches while searching (up to COLUMN_SEARCH_MAX,
 * then `atCap`). Nothing loads while the column is collapsed.
 */
function useColumnCards(column: BoardColumn, platform: Platform | undefined, search: string | undefined, collapsed: boolean) {
  const browse = useCursorPages(
    api.contentViews.column,
    collapsed || search ? "skip" : { column, platform },
    COLUMN_STEP,
  );
  const [limit, setLimit] = React.useState(COLUMN_STEP);
  const searchResult = useQuery(
    api.contentViews.columnSearch,
    collapsed || !search ? "skip" : { column, platform, search, limit },
  );
  const shownSearch = useLastResult(searchResult);

  if (search) {
    return {
      rows: shownSearch?.items,
      canLoadMore: canLoadMoreMatches(limit, shownSearch?.hasMore ?? false),
      loadingMore: searchResult === undefined,
      atCap: Boolean(shownSearch?.hasMore) && !canLoadMoreMatches(limit, true),
      loadMore: () => setLimit((l) => nextLimit(l)),
    };
  }
  return {
    rows: browse.status === "LoadingFirstPage" ? undefined : browse.results,
    canLoadMore: browse.status === "CanLoadMore" || browse.status === "LoadingMore",
    loadingMore: browse.status === "LoadingMore",
    atCap: false,
    loadMore: browse.loadMore,
  };
}

/**
 * One Pipeline column. It loads its own cards from the server, COLUMN_STEP at
 * a time ("Load more" asks for the next page), and nothing while collapsed.
 * The whole column is the drop target, so a collapsed column still takes drops.
 * The parent remounts it (via `key`) when the filters change, which starts the
 * column over at one page.
 */
export function PipelineColumn({
  stage,
  platform,
  search,
  count,
  collapsed,
  onToggleCollapsed,
  onMove,
  onDelete,
  readOnly,
}: {
  stage: BoardColumn;
  platform?: Platform;
  search?: string;
  /** The column's true size for these filters (undefined while loading). */
  count: ColumnCount | undefined;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onMove: (item: ContentItem, stage: Stage) => void;
  onDelete: (item: ContentItem) => void;
  readOnly: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const { t, f } = useI18n();
  const p = t.pipeline;
  const cards = useColumnCards(stage, platform, search, collapsed);
  const rows = cards.rows;
  const items = React.useMemo(() => withId<ContentItem>(rows), [rows]);
  const thumbIds = React.useMemo(
    () => items.flatMap((i) => (i.mediaAssetIds[0] ? [i.mediaAssetIds[0]] : [])),
    [items],
  );
  const thumbs = useMediaByIds(thumbIds);

  const countText = count
    ? count.capped
      ? fmt(t.pagination.countCapped, { count: f.number(count.count) })
      : f.number(count.count)
    : "…";
  const countSr = count ? f.plural(count.count, p.itemCount) : t.common.loading;
  const toggleLabel = fmt(collapsed ? p.expand : p.collapse, { stage: t.stages[stage] });
  const ToggleIcon = collapsed ? ChevronsUpDown : ChevronsDownUp;

  const toggle = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="shrink-0 text-muted-foreground touch:size-11"
      aria-expanded={!collapsed}
      aria-label={toggleLabel}
      title={toggleLabel}
      onClick={onToggleCollapsed}
    >
      <ToggleIcon className="size-4 md:rotate-90" aria-hidden />
    </Button>
  );
  const badge = (
    <span className="grid h-6 min-w-7 place-items-center rounded-full border-[1.5px] border-current px-1.5 text-xs font-bold tabular-nums">
      <span className="sr-only">{countSr}</span>
      <span aria-hidden>{countText}</span>
    </span>
  );

  return (
    <section
      ref={setNodeRef}
      aria-label={t.stages[stage]}
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted p-2 ring-inset transition-shadow",
        collapsed ? "md:w-14 md:shrink-0" : "md:min-w-58 md:flex-1 md:basis-0",
        isOver && "ring-2 ring-ring",
      )}
    >
      {collapsed ? (
        // Narrow strip from `md`: toggle, glyph, count, then the name written downwards.
        // Below `md` the columns stack, so it is just the header row.
        <div className="flex items-center gap-2 px-1 md:flex-col md:px-0 md:pt-1">
          {toggle}
          <StageGlyph stage={stage} size={18} className={stageMark[stage]} />
          <h2 className="flex-1 text-base font-semibold md:flex-none md:[writing-mode:vertical-rl]">
            {t.stages[stage]}
          </h2>
          {badge}
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-2 pl-2 pt-1">
            <div className="flex min-w-0 items-center gap-2">
              <StageGlyph stage={stage} size={18} className={stageMark[stage]} />
              <h2 className="truncate text-base font-semibold">{t.stages[stage]}</h2>
            </div>
            <div className="flex items-center gap-1">
              {badge}
              {toggle}
            </div>
          </div>
          <ThumbsContext.Provider value={thumbs}>
            <div className="flex min-h-40 flex-1 flex-col gap-2">
              {rows === undefined ? (
                <div className="h-40 animate-pulse rounded-lg bg-background/60" aria-label={t.common.loading} />
              ) : items.length === 0 ? (
                <EmptyState
                  size="compact"
                  className="flex-1"
                  title={search ? p.noMatches : readOnly ? p.emptyColumn : p.dropHere}
                />
              ) : (
                items.map((item) => (
                  <DraggableCard key={item.id} item={item} onMove={onMove} onDelete={onDelete} readOnly={readOnly} />
                ))
              )}
            </div>
          </ThumbsContext.Provider>
          {(cards.canLoadMore || cards.atCap) && (
            <div className="mt-2 space-y-1 text-center">
              {count && (
                <p className="text-xs text-muted-foreground">
                  {fmt(p.shownOf, { shown: f.number(items.length), total: countText })}
                </p>
              )}
              {cards.atCap ? (
                <p className="px-2 text-xs text-muted-foreground">
                  {fmt(p.searchCapped, { count: f.number(COLUMN_SEARCH_MAX) })}
                </p>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  disabled={cards.loadingMore}
                  onClick={cards.loadMore}
                >
                  {cards.loadingMore ? t.common.loading : p.loadMore}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
