"use client";

import * as React from "react";
import { useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { DAY_ITEM_CAP, eventTs, type CalendarStatus } from "@/convex/lib/contentViews";
import { withId } from "@/components/templates/personal-brand/shared/store";
import type { ContentItem, Platform } from "@/components/templates/personal-brand/shared/types";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { dayRange } from "@/lib/calendar";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { platformMeta } from "../pipeline/shared";
import { StatusChip } from "../pipeline/StatusChip";

/**
 * Every item on one day, in a side sheet. The sheet is a flex column: the
 * header stays put and the list below it scrolls on its own (min-h-0), with
 * padding so the first and last cards are never cut off.
 */
export function CalendarDayPanel({
  day,
  platform,
  status,
  onClose,
}: {
  /** The open day, or null when the panel is closed. */
  day: Date | null;
  platform?: Platform;
  status?: Exclude<CalendarStatus, "all">;
  onClose: () => void;
}) {
  const { t, f } = useI18n();
  const c = t.calendar;
  const result = useQuery(api.contentViews.calendarDay, day ? { ...dayRange(day), platform, status } : "skip");
  const items = React.useMemo(() => withId<ContentItem>(result?.items), [result]);

  return (
    <Sheet open={day !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-b border-border/60 pr-12">
          <SheetTitle>
            {day ? f.date(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : c.day}
          </SheetTitle>
          <SheetDescription>
            {result === undefined ? t.common.loading : f.plural(items.length, c.itemsOnDay)}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {result?.capped && (
            <p className="mb-3 text-xs text-muted-foreground">{fmt(c.dayCapped, { count: f.number(DAY_ITEM_CAP) })}</p>
          )}
          <ul className="space-y-3">
            {items.map((it) => (
              <li key={it.id}>
                <DayCard item={it} />
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DayCard({ item: it }: { item: ContentItem }) {
  const { t, f } = useI18n();
  const c = t.calendar;
  const ts = eventTs(it);
  const { icon: PlatformIcon, label: platformLabel } = platformMeta(it.platform);
  return (
    <div className="rounded-lg border border-border/60 bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-medium">{it.title}</p>
        {ts !== null && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{f.time(ts)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="gap-1 font-normal">
          <PlatformIcon className="size-3 shrink-0" aria-hidden />
          {platformLabel}
        </Badge>
        <Badge variant="secondary" className="font-normal">
          {t.formats[it.format]}
        </Badge>
        <StatusChip stage={it.stage} />
      </div>
      {it.caption && <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">{it.caption}</p>}
      {it.stage === "failed" && it.failureAmbiguous && (
        <p className="mt-2 rounded-sm bg-warning-tint px-2 py-1.5 text-xs font-medium text-warning-ink">
          {fmt(c.mayBeLive, { platform: platformLabel })}
        </p>
      )}
      {it.stage === "failed" && it.lastError && (
        <p className="mt-2 text-xs text-danger-text">{translateServerMessage(it.lastError, t)}</p>
      )}
      {(it.stage === "published" || (it.stage === "failed" && it.failureAmbiguous)) && it.permalink && (
        <a
          href={it.permalink}
          target="_blank"
          rel="noreferrer"
          aria-label={fmt(c.viewPostOn, { platform: platformLabel })}
          className="mt-2 inline-block text-xs font-medium text-accent-ink underline underline-offset-2"
        >
          {c.viewPost}
        </a>
      )}
    </div>
  );
}
