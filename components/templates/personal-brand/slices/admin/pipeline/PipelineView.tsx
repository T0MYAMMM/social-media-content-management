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

import { useItems, useMedia, fmtDate } from "@/components/templates/personal-brand/shared/store";
import type { ContentItem, Platform, Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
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
import { AmbiguousConfirmDialog } from "./AmbiguousConfirmDialog";
import {
  STAGES,
  stageLabel,
  platformMeta,
  formatThumb,
  columnOf,
  stageFill,
  stageMark,
  needsFill,
  focusOnFill,
} from "./shared";
import { StatusChip } from "./StatusChip";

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

function Thumb({ item }: { item: ContentItem }) {
  const media = useMedia();
  const firstId = item.mediaAssetIds[0];
  const asset = firstId ? media.find((m) => m.id === firstId) : undefined;

  if (asset) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={asset.thumbUrl || asset.url}
        alt={asset.alt || item.title}
        className="size-11 shrink-0 rounded-sm border border-border object-cover"
      />
    );
  }
  return (
    <div
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-sm text-xs font-semibold uppercase",
        formatThumb,
      )}
    >
      {item.format.slice(0, 3)}
    </div>
  );
}

/** When the card's stage happened or will happen, in the card's stage row. */
function cardWhen(item: ContentItem): string | null {
  if (item.stage === "publishing") return "Sending now";
  if (item.stage === "scheduled" && item.scheduledAt) return fmtDate(item.scheduledAt);
  if (item.stage === "failed" && item.scheduledAt) return `Was due ${fmtDate(item.scheduledAt)}`;
  if (item.stage === "published" && item.publishedAt) return fmtDate(item.publishedAt);
  return null;
}

function CardInner({
  item,
  onMove,
  onDelete,
  dragging,
  handleProps,
}: {
  item: ContentItem;
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
  dragging?: boolean;
  handleProps?: React.HTMLAttributes<HTMLButtonElement>;
}) {
  // A failure that may already be live: the only manual move is "mark published".
  const ambiguous = item.stage === "failed" && Boolean(item.failureAmbiguous);
  const when = cardWhen(item);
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
      <div className="flex items-start gap-3">
        <Thumb item={item} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-snug" title={item.title}>
            {item.title}
          </p>
          <p className={cn("mt-1 flex items-center gap-1 text-xs", subtle)}>
            <PlatformIcon className="size-3.5" aria-hidden />
            {platformLabel}, <span className="capitalize">{item.format}</span>
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className={cn(
                "-mt-1 -mr-1",
                filled ? cn("hover:bg-transparent hover:ring-1 hover:ring-current", focusOnFill) : subtle,
              )}
            >
              <MoreHorizontal className="size-4" />
              <span className="sr-only">Actions for {item.title}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {ambiguous ? (
              <DropdownMenuItem onSelect={() => onMove(item.id, "published")}>
                <CheckCircle2 className="size-4" />
                Mark published…
              </DropdownMenuItem>
            ) : (
              <>
                <DropdownMenuLabel>Move to</DropdownMenuLabel>
                {STAGES.filter((s) => s.key !== item.stage && item.stage !== "publishing").map((s) => (
                  <DropdownMenuItem key={s.key} onSelect={() => onMove(item.id, s.key)}>
                    <ArrowRight className="size-4" />
                    {s.label}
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
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Stage row: glyph and word, then the date, then the drag handle. */}
      <div className="mt-2.5 flex min-h-8 items-center gap-2 text-xs">
        {filled ? (
          <StatusChip stage={item.stage} onFill />
        ) : (
          <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
            <StageGlyph stage={item.stage} className={stageMark[item.stage]} />
            {stageLabel(item.stage)}
          </span>
        )}
        <span className={cn("ml-auto min-w-0 truncate font-medium", subtle)}>{when}</span>
        {item.stage !== "publishing" && (
          <button
            type="button"
            aria-label={`Drag ${item.title} to another stage`}
            className={cn(
              "-mr-1 grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm active:cursor-grabbing touch:size-11",
              filled ? focusOnFill : subtle,
            )}
            {...handleProps}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        )}
      </div>

      {ambiguous && (
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          May already be live. Check {platformLabel}.
        </p>
      )}
      {item.stage === "failed" && item.lastError && (
        <p className="mt-2 line-clamp-2 text-xs" title={item.lastError}>
          {item.lastError}
        </p>
      )}
      {ambiguous && item.permalink && (
        <a
          href={item.permalink}
          target="_blank"
          rel="noreferrer"
          aria-label={`View post on ${platformLabel} (opens in a new tab)`}
          className={cn(
            "mt-1.5 inline-flex items-center gap-1 rounded-sm text-xs font-semibold underline underline-offset-2 touch:min-h-11",
            focusOnFill,
          )}
        >
          View post <ExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
      {item.stage === "scheduled" && item.lastError && (
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground" title={item.lastError}>
          Retrying: {item.lastError}
        </p>
      )}
    </div>
  );
}

function DraggableCard({
  item,
  onMove,
  onDelete,
}: {
  item: ContentItem;
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    data: { stage: item.stage },
    disabled: item.stage === "publishing", // owned by the publisher while in flight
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
  onMove,
  onDelete,
}: {
  stage: Stage;
  items: ContentItem[];
  onMove: (id: string, stage: Stage) => void;
  onDelete: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted p-3 ring-inset transition-shadow",
        isOver && "ring-2 ring-ring",
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <StageGlyph stage={stage} size={18} className={stageMark[stage]} />
          <h2 className="text-base font-semibold">{stageLabel(stage)}</h2>
        </div>
        <span className="grid h-6 min-w-7 place-items-center rounded-full border-[1.5px] border-current px-1.5 text-xs font-bold tabular-nums">
          <span className="sr-only">{items.length} items</span>
          <span aria-hidden>{items.length}</span>
        </span>
      </div>
      <div ref={setNodeRef} className="flex min-h-40 flex-1 flex-col gap-2.5">
        {items.length === 0 ? (
          <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-line-strong px-2 py-6 text-center text-sm text-muted-foreground">
            Drop items here
          </p>
        ) : (
          items.map((item) => (
            <DraggableCard key={item.id} item={item} onMove={onMove} onDelete={onDelete} />
          ))
        )}
      </div>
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
 * Left or Up to the previous one (the columns stack below `lg`). The card's corner is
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

const screenReaderInstructions: ScreenReaderInstructions = {
  draggable:
    "To move this card, press Space. Use the arrow keys to pick a stage, press Space again to drop it there, or press Escape to cancel.",
};

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

export function PipelineView() {
  const items = useItems();
  const { dispatch, ready } = useStore();
  const [filter, setFilter] = React.useState<PlatformFilter>("all");
  const [activeId, setActiveId] = React.useState<string | null>(null);
  // Ambiguous failure waiting for "yes, it is live". Kept after close so the dialog text doesn't flash.
  const [markItem, setMarkItem] = React.useState<ContentItem | null>(null);
  const [markOpen, setMarkOpen] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );

  // Live-region text for keyboard and screen-reader users: card titles and stage
  // names, never the raw ids dnd-kit would read by default.
  const titleOf = React.useCallback(
    (id: string | number) => items.find((i) => i.id === String(id))?.title || "Untitled card",
    [items],
  );
  const announcements = React.useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) =>
        `Picked up ${titleOf(active.id)}. Use the arrow keys to pick a stage.`,
      onDragOver: ({ active, over }) =>
        over && isColumn(over.id)
          ? `${titleOf(active.id)} is over ${stageLabel(over.id)}.`
          : `${titleOf(active.id)} is not over a stage.`,
      onDragEnd: ({ active, over }) =>
        over && isColumn(over.id)
          ? `${titleOf(active.id)} was dropped on ${stageLabel(over.id)}.`
          : `${titleOf(active.id)} was dropped. It did not move.`,
      onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled. It did not move.`,
    }),
    [titleOf],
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

  const move = React.useCallback(
    (id: string, stage: Stage) => {
      const item = items.find((i) => i.id === id);
      if (!item || item.stage === stage || columnOf(item.stage) === stage) return;
      if (item.stage === "publishing") {
        toast.error("This item is publishing right now.");
        return;
      }
      if (item.failureAmbiguous && stage === "published") {
        setMarkItem(item);
        setMarkOpen(true);
        return;
      }
      // Other moves of an ambiguous item are refused by the server; its reason is toasted by the store.
      if (stage === "scheduled" && !item.scheduledAt) {
        toast.error("Pick a publish time first: open the item in Studio and use Schedule.");
        return;
      }
      void dispatch({ type: "item.setStage", id, stage }).then((ok) => {
        if (ok) toast.success(`Moved “${item.title}” to ${stageLabel(stage)}`);
      });
    },
    [items, dispatch],
  );

  const remove = React.useCallback(
    (id: string) => {
      const item = items.find((i) => i.id === id);
      void dispatch({ type: "item.delete", id }).then((ok) => {
        if (ok) toast.success(item ? `Deleted “${item.title}”` : "Item deleted");
      });
    },
    [items, dispatch],
  );

  const markPublished = () => {
    setMarkOpen(false);
    if (!markItem) return;
    const { id, title } = markItem;
    void dispatch({ type: "item.setStage", id, stage: "published" }).then((ok) => {
      if (ok) toast.success(`Marked “${title}” as published`);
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
          <p className="text-xs font-semibold text-muted-foreground">Workflow</p>
          <PageTitle>Pipeline</PageTitle>
          <p className="text-sm text-muted-foreground">
            Drag a card, or focus its handle and press Space, to move it to another stage. Changes save
            instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STAGES.map((s) => (
              <StatCard
                key={s.key}
                icon={STAGE_STAT_ICONS[s.key]}
                label={s.label}
                value={byStage[s.key].length}
              />
            ))}
          </div>
          <div role="group" aria-label="Filter by platform" className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-1">
            {(["all", "instagram", "threads"] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={filter === p ? "default" : "ghost"}
                aria-pressed={filter === p}
                className="h-9 px-3 capitalize"
                onClick={() => setFilter(p)}
              >
                {p}
              </Button>
            ))}
          </div>
        </div>
      </section>

      {!ready ? (
        <div className="grid gap-4 lg:grid-cols-4">
          {STAGES.map((s) => (
            <div key={s.key} className="h-64 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          accessibility={{ announcements, screenReaderInstructions }}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="grid gap-4 lg:grid-cols-4">
            {STAGES.map((s) => (
              <Column
                key={s.key}
                stage={s.key}
                items={byStage[s.key]}
                onMove={move}
                onDelete={remove}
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
      )}

      <AmbiguousConfirmDialog
        open={markOpen}
        onOpenChange={setMarkOpen}
        title="Mark as published?"
        notice={markItem?.lastError ?? AMBIGUOUS_LOCKED_REASON}
        consequence={`Only confirm if you can see the post on ${
          markItem ? platformMeta(markItem.platform).label : "the platform"
        }. Cadence will record it as published and stop treating it as failed.`}
        confirmLabel="Mark published"
        onConfirm={markPublished}
      />
    </div>
  );
}
