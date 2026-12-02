"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, MoreHorizontal, Trash2, ArrowRight, CheckCircle2, ExternalLink, GripVertical } from "lucide-react";

import type { ContentItem, MediaAsset, Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { STAGES, platformMeta, formatThumb, stageFill, stageMark, needsFill, focusOnFill } from "./shared";
import { StatusChip } from "./StatusChip";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { fmt, type Formatter } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";

/** What a dragged card carries: the board reads the item and its thumbnail from here. */
export type CardDragData = { stage: Stage; item: ContentItem; asset?: MediaAsset };

/** Card thumbnails, looked up per column (the Gallery is not in the store). */
export const ThumbsContext = React.createContext<Map<string, MediaAsset> | undefined>(undefined);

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

export function CardInner({
  item,
  onMove,
  onDelete,
  dragging,
  handleProps,
  readOnly,
}: {
  item: ContentItem;
  onMove: (item: ContentItem, stage: Stage) => void;
  onDelete: (item: ContentItem) => void;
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
                  <DropdownMenuItem onSelect={() => onMove(item, "published")}>
                    <CheckCircle2 className="size-4" />
                    {t.pipeline.markPublishedMenu}
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuLabel>{t.pipeline.moveTo}</DropdownMenuLabel>
                    {STAGES.filter((s) => s.key !== item.stage && item.stage !== "publishing").map((s) => (
                      <DropdownMenuItem key={s.key} onSelect={() => onMove(item, s.key)}>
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
                  onSelect={() => onDelete(item)}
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

export function DraggableCard({
  item,
  onMove,
  onDelete,
  readOnly,
}: {
  item: ContentItem;
  onMove: (item: ContentItem, stage: Stage) => void;
  onDelete: (item: ContentItem) => void;
  readOnly: boolean;
}) {
  const thumbs = React.useContext(ThumbsContext);
  const firstId = item.mediaAssetIds[0];
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    // The board reads the card (and its thumbnail, for the drag overlay) from here.
    data: { stage: item.stage, item, asset: firstId ? thumbs?.get(firstId) : undefined } satisfies CardDragData,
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
