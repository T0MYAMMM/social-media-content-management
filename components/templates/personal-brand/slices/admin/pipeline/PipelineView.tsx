"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  closestCorners,
  type Announcements,
  type DragStartEvent,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import {
  AlertTriangle,
  MoreHorizontal,
  Trash2,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GripVertical,
} from "lucide-react";

import { useItems } from "@/components/templates/personal-brand/shared/store";
import { useMediaByIds } from "@/components/templates/personal-brand/shared/use-media-by-ids";
import type { ContentItem, MediaAsset, Platform, Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { useStore } from "@/components/templates/personal-brand/shared/store";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { StatCard } from "@/components/templates/_shared/ui/stat-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AMBIGUOUS_LOCKED_REASON } from "@/convex/lib/publishState";
import { cn } from "@/lib/utils";
import { COLUMN_LIMIT, capColumn } from "@/lib/column-cap";
import { AmbiguousConfirmDialog } from "./AmbiguousConfirmDialog";
import {
  STAGES,
  platformMeta,
  formatThumb,
  columnOf,
  stageFill,
  stageMark,
  needsFill,
  focusOnFill,
} from "./shared";
import { StatusChip } from "./StatusChip";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { fmt, type Formatter } from "@/lib/i18n/format";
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

type PlatformFilter = "all" | Platform;

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

/** Card thumbnails, looked up once for the whole board (the Gallery is not in the store). */
const ThumbsContext = React.createContext<Map<string, MediaAsset> | undefined>(undefined);

function Thumb({ item }: { item: ContentItem }) {
  const thumbs = React.useContext(ThumbsContext);
  const firstId = item.mediaAssetIds[0];
  const asset = firstId ? thumbs?.get(firstId) : undefined;

  if (asset) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={asset.thumbUrl || asset.url}
        alt={asset.alt || item.title}
        className="size-10 shrink-0 rounded-sm border border-border object-cover"
      />
    );
  }
  return (
    <div
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-sm text-xs font-semibold uppercase",
        formatThumb,
      )}
    >
      {item.format.slice(0, 3)}
    </div>
  );
}

/** When the card's stage happened or will happen, in the card's stage row. */
function cardWhen(item: ContentItem, t: Dictionary, f: Formatter): string | null {
  if (item.stage === "publishing") return t.pipeline.sendingNow;
  if (item.stage === "scheduled" && item.scheduledAt) return f.date(item.scheduledAt);
  if (item.stage === "failed" && item.scheduledAt) return fmt(t.pipeline.wasDue, { date: f.date(item.scheduledAt) });
  if (item.stage === "published" && item.publishedAt) return f.date(item.publishedAt);
  return null;
}

function CardInner({
  item,
  onMove,
  onDelete,
  dragging,
  handleProps,
  readOnly,
}: {
  item: ContentItem;
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
  dragging?: boolean;
  handleProps?: React.HTMLAttributes<HTMLButtonElement>;
  /** Viewers: no card menu and no drag handle. */
  readOnly?: boolean;
}) {
  // A failure that may already be live: the only manual move is "mark published".
  const ambiguous = item.stage === "failed" && Boolean(item.failureAmbiguous);
  const { t, f } = useI18n();
  const when = cardWhen(item, t, f);
  const { label: platformLabel, icon: PlatformIcon } = platformMeta(item.platform);
  // Quiet board (DESIGN.md): plain surface cards; only Failed and Publishing keep the
  // stage fill. On a fill every text uses the stage ink, so the muted tone is dropped.
  const filled = needsFill(item.stage);
  const subtle = filled ? "" : "text-muted-foreground";

  return (
    <div
      className={cn(
        "group rounded-lg border p-3 transition-[border-color,box-shadow]",
        filled ? cn(stageFill[item.stage], "border-transparent hover:border-current") : "border-line-strong bg-card hover:border-muted-foreground",
        dragging && "border-muted-foreground shadow-drag",
      )}
    >
      {/* Title row: the title gets every pixel beside the thumb and wraps to two lines. */}
      <div className="flex items-start gap-3">
        <Thumb item={item} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-snug wrap-break-word" title={item.title}>
            {item.title}
          </p>
          <p className={cn("mt-1 flex items-center gap-1 text-xs", subtle)}>
            <PlatformIcon className="size-3.5 shrink-0" aria-hidden />
            {platformLabel}, <span>{t.formats[item.format]}</span>
          </p>
        </div>
      </div>

      {/* Stage row: stage and date on the left (the date wraps under the stage when the
          column is narrow, it is never cut), then the card menu and the drag handle. */}
      <div className="mt-2.5 flex items-start gap-1">
        <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {filled ? (
            <StatusChip stage={item.stage} onFill />
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
              <StageGlyph stage={item.stage} className={stageMark[item.stage]} />
              {t.stages[item.stage]}
            </span>
          )}
          {when && <span className={cn("font-medium whitespace-nowrap", subtle)}>{when}</span>}
        </div>
        {!readOnly && (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={cn(
                    "shrink-0",
                    filled ? cn("hover:bg-transparent hover:ring-1 hover:ring-current", focusOnFill) : subtle,
                  )}
                >
                  <MoreHorizontal className="size-4" />
                  <span className="sr-only">{fmt(t.pipeline.actionsFor, { title: item.title })}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {ambiguous ? (
                  <DropdownMenuItem onSelect={() => onMove(item.id, "published")}>
                    <CheckCircle2 className="size-4" />
                    {t.pipeline.markPublishedMenu}
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuLabel>{t.pipeline.moveTo}</DropdownMenuLabel>
                    {STAGES.filter((s) => s.key !== item.stage && item.stage !== "publishing").map((s) => (
                      <DropdownMenuItem key={s.key} onSelect={() => onMove(item.id, s.key)}>
                        <ArrowRight className="size-4" />
                        {t.stages[s.key]}
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={item.stage === "publishing"}
                  onSelect={() => onDelete(item.id)}
                >
                  <Trash2 className="size-4" />
                  {t.common.delete}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {item.stage !== "publishing" && (
              <button
                type="button"
                aria-label={fmt(t.pipeline.dragTo, { title: item.title })}
                className={cn(
                  "-mr-1 grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm active:cursor-grabbing touch:size-11",
                  filled ? focusOnFill : subtle,
                )}
                {...handleProps}
              >
                <GripVertical className="size-4" aria-hidden />
              </button>
            )}
          </>
        )}
      </div>

      {ambiguous && (
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          {fmt(t.pipeline.mayBeLive, { platform: platformLabel })}
        </p>
      )}
      {item.stage === "failed" && item.lastError && (
        <p className="mt-2 text-xs wrap-break-word">
          {translateServerMessage(item.lastError, t)}
        </p>
      )}
      {ambiguous && item.permalink && (
        <a
          href={item.permalink}
          target="_blank"
          rel="noreferrer"
          aria-label={fmt(t.pipeline.viewPostOn, { platform: platformLabel })}
          className={cn(
            "mt-1.5 inline-flex items-center gap-1 rounded-sm text-xs font-semibold underline underline-offset-2 touch:min-h-11",
            focusOnFill,
          )}
        >
          {t.pipeline.viewPost} <ExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
      {item.stage === "scheduled" && item.lastError && (
        <p className="mt-2 text-xs text-muted-foreground wrap-break-word">
          {fmt(t.pipeline.retrying, { error: translateServerMessage(item.lastError, t) })}
        </p>
      )}
    </div>
  );
}

function DraggableCard({
  item,
  onMove,
  onDelete,
  readOnly,
}: {
  item: ContentItem;
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
  readOnly: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    data: { stage: item.stage },
    // Owned by the publisher while in flight; viewers can't move cards.
    disabled: readOnly || item.stage === "publishing",
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(isDragging && "opacity-40")}
    >
      <CardInner
        item={item}
        onMove={onMove}
        onDelete={onDelete}
        readOnly={readOnly}
        handleProps={{ ...attributes, ...(listeners as React.HTMLAttributes<HTMLButtonElement>) }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Column                                                                     */
/* -------------------------------------------------------------------------- */

function Column({
  stage,
  items,
  hidden,
  expanded,
  onToggle,
  total,
  onMove,
  onDelete,
  readOnly,
}: {
  stage: Stage;
  /** The cards on show: the first COLUMN_LIMIT unless the column is expanded. */
  items: readonly ContentItem[];
  /** Cards left out until "Show all". */
  hidden: number;
  expanded: boolean;
  onToggle: () => void;
  /** Every card in the column. */
  total: number;
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
  readOnly: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const { t, f } = useI18n();

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted p-2 ring-inset transition-shadow",
        isOver && "ring-2 ring-ring",
      )}
    >
      <div className="mb-2 flex items-center justify-between px-2 pt-1">
        <div className="flex items-center gap-2">
          <StageGlyph stage={stage} size={18} className={stageMark[stage]} />
          <h2 className="text-base font-semibold">{t.stages[stage]}</h2>
        </div>
        <span className="grid h-6 min-w-7 place-items-center rounded-full border-[1.5px] border-current px-1.5 text-xs font-bold tabular-nums">
          <span className="sr-only">{f.plural(total, t.pipeline.itemCount)}</span>
          <span aria-hidden>{f.number(total)}</span>
        </span>
      </div>
      <div ref={setNodeRef} className="flex min-h-40 flex-1 flex-col gap-2">
        {items.length === 0 ? (
          <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-line-strong px-2 py-6 text-center text-sm text-muted-foreground">
            {readOnly ? t.pipeline.emptyColumn : t.pipeline.dropHere}
          </p>
        ) : (
          items.map((item) => (
            <DraggableCard key={item.id} item={item} onMove={onMove} onDelete={onDelete} readOnly={readOnly} />
          ))
        )}
      </div>
      {(hidden > 0 || (expanded && total > COLUMN_LIMIT)) && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? t.pipeline.showFewer : fmt(t.pipeline.showAll, { count: f.number(total) })}
        </Button>
      )}
    </div>
  );
}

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
 * width equally and never shrink below 14.5rem. When four columns do not fit, the
 * board scrolls sideways instead of squeezing the cards (titles and dates stay whole).
 */
const BOARD =
  "grid gap-3 md:auto-cols-[minmax(14.5rem,1fr)] md:grid-flow-col md:overflow-x-auto md:pb-2";

export function PipelineView() {
  const items = useItems();
  const { dispatch, ready } = useStore();
  const canEdit = useCanEdit();
  const [filter, setFilter] = React.useState<PlatformFilter>("all");
  const [activeId, setActiveId] = React.useState<string | null>(null);
  // Ambiguous failure waiting for "yes, it is live". Kept after close so the dialog text doesn't flash.
  const [markItem, setMarkItem] = React.useState<ContentItem | null>(null);
  const [markOpen, setMarkOpen] = React.useState(false);
  const { t } = useI18n();
  const screenReaderInstructions = React.useMemo<ScreenReaderInstructions>(
    () => ({ draggable: t.pipeline.srInstructions }),
    [t],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );

  // Live-region text for keyboard and screen-reader users: card titles and stage
  // names, never the raw ids dnd-kit would read by default.
  const titleOf = React.useCallback(
    (id: string | number) => items.find((i) => i.id === String(id))?.title || t.pipeline.untitledCard,
    [items, t],
  );
  const announcements = React.useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) => fmt(t.pipeline.srPickedUp, { title: titleOf(active.id) }),
      onDragOver: ({ active, over }) =>
        over && isColumn(over.id)
          ? fmt(t.pipeline.srOver, { title: titleOf(active.id), stage: t.stages[over.id] })
          : fmt(t.pipeline.srNotOver, { title: titleOf(active.id) }),
      onDragEnd: ({ active, over }) =>
        over && isColumn(over.id)
          ? fmt(t.pipeline.srDropped, { title: titleOf(active.id), stage: t.stages[over.id] })
          : fmt(t.pipeline.srDroppedNoMove, { title: titleOf(active.id) }),
      onDragCancel: ({ active }) => fmt(t.pipeline.srCancelled, { title: titleOf(active.id) }),
    }),
    [titleOf, t],
  );

  const visible = React.useMemo(
    () => (filter === "all" ? items : items.filter((i) => i.platform === filter)),
    [items, filter],
  );

  const byStage = React.useMemo(() => {
    const map: Record<Stage, ContentItem[]> = {
      ideation: [],
      production: [],
      scheduled: [],
      publishing: [],
      published: [],
      failed: [],
    };
    for (const it of visible) map[columnOf(it.stage)].push(it);
    return map;
  }, [visible]);

  // Long columns (Published above all) show their newest COLUMN_LIMIT cards until expanded.
  const [expanded, setExpanded] = React.useState<Partial<Record<Stage, boolean>>>({});
  const columns = React.useMemo(
    () =>
      Object.fromEntries(STAGE_KEYS.map((k) => [k, capColumn(byStage[k], !!expanded[k])])) as Record<
        Stage,
        ReturnType<typeof capColumn<ContentItem>>
      >,
    [byStage, expanded],
  );

  // Thumbnails only for the cards on show.
  const thumbIds = React.useMemo(
    () => STAGE_KEYS.flatMap((k) => columns[k].shown.flatMap((i) => (i.mediaAssetIds[0] ? [i.mediaAssetIds[0]] : []))),
    [columns],
  );
  const thumbs = useMediaByIds(thumbIds);

  const move = React.useCallback(
    (id: string, stage: Stage) => {
      const item = items.find((i) => i.id === id);
      if (!item || item.stage === stage || columnOf(item.stage) === stage) return;
      if (item.stage === "publishing") {
        toast.error(t.pipeline.toastPublishing);
        return;
      }
      if (item.failureAmbiguous && stage === "published") {
        setMarkItem(item);
        setMarkOpen(true);
        return;
      }
      // Other moves of an ambiguous item are refused by the server; its reason is toasted by the store.
      if (stage === "scheduled" && !item.scheduledAt) {
        toast.error(t.pipeline.toastPickTime);
        return;
      }
      void dispatch({ type: "item.setStage", id, stage }).then((ok) => {
        if (ok) toast.success(fmt(t.pipeline.toastMoved, { title: item.title, stage: t.stages[stage] }));
      });
    },
    [items, dispatch, t],
  );

  const remove = React.useCallback(
    (id: string) => {
      const item = items.find((i) => i.id === id);
      void dispatch({ type: "item.delete", id }).then((ok) => {
        if (ok) toast.success(item ? fmt(t.pipeline.toastDeleted, { title: item.title }) : t.pipeline.toastItemDeleted);
      });
    },
    [items, dispatch, t],
  );

  const markPublished = () => {
    setMarkOpen(false);
    if (!markItem) return;
    const { id, title } = markItem;
    void dispatch({ type: "item.setStage", id, stage: "published" }).then((ok) => {
      if (ok) toast.success(fmt(t.pipeline.toastMarked, { title }));
    });
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const target = over.id as Stage;
    if (isColumn(target)) move(String(active.id), target);
  };

  const activeItem = activeId ? items.find((i) => i.id === activeId) ?? null : null;

  return (
    <div className="space-y-8">
      <section className="reveal space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">{t.pipeline.eyebrow}</p>
          <PageTitle>{t.pipeline.title}</PageTitle>
          {canEdit ? (
            <p className="text-sm text-muted-foreground">{t.pipeline.intro}</p>
          ) : (
            <ReadOnlyNote className="mt-2" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STAGES.map((s) => (
              <StatCard
                key={s.key}
                icon={STAGE_STAT_ICONS[s.key]}
                label={t.stages[s.key]}
                value={byStage[s.key].length}
              />
            ))}
          </div>
          <div role="group" aria-label={t.pipeline.filterLabel} className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-1">
            {(["all", "instagram", "threads"] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={filter === p ? "default" : "ghost"}
                aria-pressed={filter === p}
                className="h-9 px-3"
                onClick={() => setFilter(p)}
              >
                {p === "all" ? t.pipeline.filterAll : platformMeta(p).label}
              </Button>
            ))}
          </div>
        </div>
      </section>

      {!ready ? (
        <div className={BOARD}>
          {STAGES.map((s) => (
            <div key={s.key} className="h-64 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : (
        <ThumbsContext.Provider value={thumbs}>
          <DndContext
            sensors={sensors}
            accessibility={{ announcements, screenReaderInstructions }}
            collisionDetection={closestCorners}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className={BOARD}>
              {STAGES.map((s) => (
                <Column
                  key={s.key}
                  stage={s.key}
                  items={columns[s.key].shown}
                  hidden={columns[s.key].hidden}
                  total={byStage[s.key].length}
                  expanded={!!expanded[s.key]}
                  onToggle={() => setExpanded((e) => ({ ...e, [s.key]: !e[s.key] }))}
                  onMove={move}
                  onDelete={remove}
                  readOnly={!canEdit}
                />
              ))}
            </div>
            <DragOverlay dropAnimation={null}>
              {activeItem ? (
                <div className="w-72 -rotate-2 cursor-grabbing motion-reduce:rotate-0">
                  <CardInner item={activeItem} onMove={move} onDelete={remove} dragging />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </ThumbsContext.Provider>
      )}

      <AmbiguousConfirmDialog
        open={markOpen}
        onOpenChange={setMarkOpen}
        title={t.pipeline.markTitle}
        notice={translateServerMessage(markItem?.lastError ?? AMBIGUOUS_LOCKED_REASON, t)}
        consequence={fmt(t.pipeline.markConsequence, {
          platform: markItem ? platformMeta(markItem.platform).label : t.pipeline.thePlatform,
        })}
        confirmLabel={t.pipeline.markConfirm}
        onConfirm={markPublished}
      />
    </div>
  );
}
