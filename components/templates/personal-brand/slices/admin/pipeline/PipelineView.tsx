"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  type Active,
  type Announcements,
  type DragStartEvent,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import { toast } from "sonner";
import { Search } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { BOARD_COLUMNS } from "@/convex/lib/contentViews";
import { useStore } from "@/components/templates/personal-brand/shared/store";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { ContentItem, Platform, Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { useListParams } from "@/hooks/use-list-params";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/shared/page-title";
import { StatCard } from "@/components/templates/_shared/ui/stat-card";
import { AMBIGUOUS_LOCKED_REASON } from "@/convex/lib/publishState";
import { logError } from "@/lib/shared/error";
import { cn } from "@/lib/utils";
import { AmbiguousConfirmDialog } from "./AmbiguousConfirmDialog";
import { CardInner, ThumbsContext, type CardDragData } from "./PipelineCard";
import { PipelineColumn } from "./PipelineColumn";
import { moveCardOptimistically } from "./optimistic-move";
import { useCollapsedColumns } from "./use-collapsed-columns";
import { STAGES, PLATFORMS, platformMeta, columnOf, stageMark } from "./shared";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";

/** Stage glyph in its mark colour, shaped for StatCard's `icon` slot. */
const stageStatIcon = (stage: Stage) =>
  function StageStatIcon({ className }: { className?: string }) {
    return <StageGlyph stage={stage} className={cn(className, stageMark[stage])} />;
  };
const STAGE_STAT_ICONS = Object.fromEntries(STAGES.map((s) => [s.key, stageStatIcon(s.key)])) as Record<
  Stage,
  React.ComponentType<{ className?: string }>
>;

/** Wait after the last keystroke before the search goes to the URL and the server. */
const SEARCH_DELAY_MS = 300;

const dragData = (active: Active | null | undefined) => active?.data.current as CardDragData | undefined;

/* -------------------------------------------------------------------------- */
/* Keyboard move                                                              */
/* -------------------------------------------------------------------------- */

const STAGE_KEYS = STAGES.map((s) => s.key);
const isColumn = (id: unknown): id is Stage => STAGE_KEYS.includes(id as Stage);

/**
 * Arrow keys move a lifted card one whole column: Right or Down to the next stage,
 * Left or Up to the previous one (the columns stack below `md`). The card's corner is
 * placed just inside the target column's drop area, so `closestCorners` picks it.
 */
const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const step =
    event.code === "ArrowRight" || event.code === "ArrowDown"
      ? 1
      : event.code === "ArrowLeft" || event.code === "ArrowUp"
        ? -1
        : 0;
  if (step === 0) return undefined;
  event.preventDefault();

  const overId = context.over?.id;
  const from = isColumn(overId)
    ? overId
    : columnOf((context.active?.data.current?.stage as Stage | undefined) ?? "ideation");
  const target = STAGE_KEYS[STAGE_KEYS.indexOf(from) + step];
  const rect = target ? context.droppableRects.get(target) : undefined;
  if (!rect) return undefined;
  return { x: rect.left + 8, y: rect.top + 8 };
};

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Board layout: columns stack on phones; from `md` they sit side by side, share the
 * width and never shrink below 14.5rem (a collapsed column is a narrow strip). When
 * the columns do not fit, the board scrolls sideways instead of squeezing the cards.
 */
const BOARD = "flex flex-col gap-3 md:flex-row md:items-stretch md:overflow-x-auto md:pb-2";

export function PipelineView() {
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  const { t, f } = useI18n();
  const p = t.pipeline;

  // Search and platform live in the URL (?q=&platform=), like the other lists.
  const { get, set } = useListParams();
  const urlQuery = get("q") ?? "";
  const platform = PLATFORMS.find((x) => x.key === get("platform"))?.key as Platform | undefined;
  const [query, setQuery] = React.useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = React.useState(urlQuery);
  if (seenUrlQuery !== urlQuery) {
    // Back/forward changed the search: show it in the box (typing already matches it).
    setSeenUrlQuery(urlQuery);
    if (query.trim() !== urlQuery) setQuery(urlQuery);
  }
  React.useEffect(() => {
    if (query.trim() === urlQuery.trim()) return;
    const timer = setTimeout(() => set({ q: query.trim() }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, urlQuery, set]);
  const search = urlQuery.trim() || undefined;

  const counts = useQuery(api.contentViews.columnCounts, { platform, search });
  const [collapsed, toggleCollapsed] = useCollapsedColumns();

  const [activeDrag, setActiveDrag] = React.useState<CardDragData | null>(null);
  // Ambiguous failure waiting for "yes, it is live". Kept after close so the dialog text doesn't flash.
  const [markItem, setMarkItem] = React.useState<ContentItem | null>(null);
  const [markOpen, setMarkOpen] = React.useState(false);
  const screenReaderInstructions = React.useMemo<ScreenReaderInstructions>(
    () => ({ draggable: p.srInstructions }),
    [p],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );

  // Live-region text for keyboard and screen-reader users: card titles and stage
  // names, never the raw ids dnd-kit would read by default.
  const announcements = React.useMemo<Announcements>(() => {
    const titleOf = (active: Active) => dragData(active)?.item.title || p.untitledCard;
    return {
      onDragStart: ({ active }) => fmt(p.srPickedUp, { title: titleOf(active) }),
      onDragOver: ({ active, over }) =>
        over && isColumn(over.id)
          ? fmt(p.srOver, { title: titleOf(active), stage: t.stages[over.id] })
          : fmt(p.srNotOver, { title: titleOf(active) }),
      onDragEnd: ({ active, over }) =>
        over && isColumn(over.id)
          ? fmt(p.srDropped, { title: titleOf(active), stage: t.stages[over.id] })
          : fmt(p.srDroppedNoMove, { title: titleOf(active) }),
      onDragCancel: ({ active }) => fmt(p.srCancelled, { title: titleOf(active) }),
    };
  }, [p, t]);

  // Stage changes show on the board at once; the server's answer replaces the guess.
  const setStage = useMutation(api.content.setStage).withOptimisticUpdate(moveCardOptimistically);
  const commitStage = React.useCallback(
    async (item: ContentItem, stage: Stage, success: string) => {
      try {
        await setStage({ id: item.id as Id<"contentItems">, stage });
        toast.success(success);
      } catch (e) {
        logError("pipeline", e, { action: "item.setStage" });
        toast.error(t.storeErrors.itemSetStage, { description: errorMessage(e, t) });
      }
    },
    [setStage, t],
  );

  const move = React.useCallback(
    (item: ContentItem, stage: Stage) => {
      if (item.stage === stage || columnOf(item.stage) === stage) return;
      if (item.stage === "publishing") {
        toast.error(p.toastPublishing);
        return;
      }
      if (item.failureAmbiguous && stage === "published") {
        setMarkItem(item);
        setMarkOpen(true);
        return;
      }
      // Other moves of an ambiguous item are refused by the server; its reason is toasted.
      if (stage === "scheduled" && !item.scheduledAt) {
        toast.error(p.toastPickTime);
        return;
      }
      void commitStage(item, stage, fmt(p.toastMoved, { title: item.title, stage: t.stages[stage] }));
    },
    [commitStage, p, t],
  );

  const remove = React.useCallback(
    (item: ContentItem) => {
      void dispatch({ type: "item.delete", id: item.id }).then((ok) => {
        if (ok) toast.success(fmt(p.toastDeleted, { title: item.title }));
      });
    },
    [dispatch, p],
  );

  const markPublished = () => {
    setMarkOpen(false);
    if (!markItem) return;
    void commitStage(markItem, "published", fmt(p.toastMarked, { title: markItem.title }));
  };

  const onDragStart = (e: DragStartEvent) => setActiveDrag(dragData(e.active) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setActiveDrag(null);
    const { active, over } = e;
    const item = dragData(active)?.item;
    if (!over || !item) return;
    if (isColumn(over.id)) move(item, over.id);
  };

  const overlayThumbs = React.useMemo(
    () => new Map(activeDrag?.asset ? [[activeDrag.asset.id, activeDrag.asset]] : []),
    [activeDrag],
  );
  const countLabel = (stage: Stage) => {
    const c = counts?.[stage as keyof typeof counts];
    if (!c) return "…";
    return c.capped ? fmt(t.pagination.countCapped, { count: f.number(c.count) }) : f.number(c.count);
  };
  // A filter change starts every column over at its first step.
  const filterKey = `${platform ?? "all"}|${search ?? ""}`;

  return (
    <div className="space-y-8">
      <section className="reveal space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">{p.eyebrow}</p>
          <PageTitle>{p.title}</PageTitle>
          {canEdit ? (
            <p className="text-sm text-muted-foreground">{p.intro}</p>
          ) : (
            <ReadOnlyNote className="mt-2" />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STAGES.map((s) => (
            <StatCard key={s.key} icon={STAGE_STAT_ICONS[s.key]} label={t.stages[s.key]} value={countLabel(s.key)} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={p.searchPlaceholder}
              aria-label={p.searchLabel}
              className="pl-9"
            />
          </div>
          <div
            role="group"
            aria-label={p.filterLabel}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-1"
          >
            {(["all", "instagram", "threads"] as const).map((key) => {
              const active = (platform ?? "all") === key;
              return (
                <Button
                  key={key}
                  size="sm"
                  variant={active ? "default" : "ghost"}
                  aria-pressed={active}
                  className="h-9 px-3"
                  onClick={() => set({ platform: key })}
                >
                  {key === "all" ? p.filterAll : platformMeta(key).label}
                </Button>
              );
            })}
          </div>
        </div>
      </section>

      <DndContext
        sensors={sensors}
        accessibility={{ announcements, screenReaderInstructions }}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveDrag(null)}
      >
        <div className={BOARD}>
          {BOARD_COLUMNS.map((stage) => (
            <PipelineColumn
              key={`${stage}|${filterKey}`}
              stage={stage}
              platform={platform}
              search={search}
              count={counts?.[stage]}
              collapsed={collapsed.includes(stage)}
              onToggleCollapsed={() => toggleCollapsed(stage)}
              onMove={move}
              onDelete={remove}
              readOnly={!canEdit}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeDrag ? (
            <ThumbsContext.Provider value={overlayThumbs}>
              <div className="w-72 -rotate-2 cursor-grabbing motion-reduce:rotate-0">
                <CardInner item={activeDrag.item} onMove={move} onDelete={remove} dragging />
              </div>
            </ThumbsContext.Provider>
          ) : null}
        </DragOverlay>
      </DndContext>

      <AmbiguousConfirmDialog
        open={markOpen}
        onOpenChange={setMarkOpen}
        title={p.markTitle}
        notice={translateServerMessage(markItem?.lastError ?? AMBIGUOUS_LOCKED_REASON, t)}
        consequence={fmt(p.markConsequence, {
          platform: markItem ? platformMeta(markItem.platform).label : p.thePlatform,
        })}
        confirmLabel={p.markConfirm}
        onConfirm={markPublished}
      />
    </div>
  );
}
