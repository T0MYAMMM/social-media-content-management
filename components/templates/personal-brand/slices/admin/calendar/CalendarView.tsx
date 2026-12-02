"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, CalendarDays, CalendarClock } from "lucide-react";

import { useItems } from "@/components/templates/personal-brand/shared/store";
import type { ContentItem, Stage } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { platformMeta, stageFill } from "../pipeline/shared";
import { StatusChip } from "../pipeline/StatusChip";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";

/** A Sunday, so index 0..6 gives Sunday..Saturday for the weekday header. */
const FIRST_SUNDAY = new Date(2026, 0, 4);

// The timestamp a scheduled/published item lands on, if any.
function itemTs(item: ContentItem): number | null {
  if (item.stage === "published" && item.publishedAt) return item.publishedAt;
  if (
    (item.stage === "scheduled" || item.stage === "publishing" || item.stage === "failed") &&
    item.scheduledAt
  ) {
    return item.scheduledAt;
  }
  return null;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const tsDayKey = (ts: number) => dayKey(new Date(ts));

function buildGrid(viewDate: Date): Date[] {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay()); // back up to Sunday
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}


function PlatformDot({ platform }: { platform: ContentItem["platform"] }) {
  const { icon: Icon, label } = platformMeta(platform);
  return <Icon className="size-3 shrink-0" aria-label={label} />;
}

const StageBadge = ({ stage }: { stage: Stage }) => <StatusChip stage={stage} />;

/* -------------------------------------------------------------------------- */

export function CalendarView() {
  const items = useItems();
  const [viewDate, setViewDate] = React.useState(() => new Date());
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const { t, f } = useI18n();
  const c = t.calendar;
  const weekdays = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        f.date(new Date(2026, 0, FIRST_SUNDAY.getDate() + i), { weekday: "short" }),
      ),
    [f],
  );
  const fmtTime = (ts: number) => f.time(ts);
  const fmtDayLong = (ts: number) =>
    f.date(ts, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const monthTitle = f.date(viewDate, { month: "long", year: "numeric" });

  // Scheduled + published only, indexed by day.
  const dated = React.useMemo(
    () =>
      items
        .map((it) => ({ it, ts: itemTs(it) }))
        .filter((x): x is { it: ContentItem; ts: number } => x.ts !== null),
    [items],
  );

  const byDay = React.useMemo(() => {
    const map = new Map<string, { it: ContentItem; ts: number }[]>();
    for (const entry of dated) {
      const k = tsDayKey(entry.ts);
      const arr = map.get(k) ?? [];
      arr.push(entry);
      map.set(k, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.ts - b.ts);
    return map;
  }, [dated]);

  const grid = React.useMemo(() => buildGrid(viewDate), [viewDate]);
  const month = viewDate.getMonth();
  const todayKey = dayKey(new Date());

  const timeline = React.useMemo(
    () => [...dated].sort((a, b) => b.ts - a.ts).slice(0, 12),
    [dated],
  );

  const selected = selectedKey ? byDay.get(selectedKey) ?? [] : [];

  const [focusIdx, setFocusIdx] = React.useState<number | null>(null);
  const shiftMonth = (delta: number) => {
    setFocusIdx(null);
    setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1));
  };
  const goToday = () => {
    setFocusIdx(null);
    setViewDate(new Date());
  };

  // Roving tabindex: the grid is one Tab stop; arrow keys move between days.
  const cellRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const defaultIdx = React.useMemo(() => {
    const today = grid.findIndex((d) => dayKey(d) === todayKey);
    return today >= 0 ? today : grid.findIndex((d) => d.getMonth() === month);
  }, [grid, todayKey, month]);
  const activeIdx = focusIdx ?? defaultIdx;

  const onGridKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const col = i % 7;
    const next =
      e.key === "ArrowRight" ? i + 1
      : e.key === "ArrowLeft" ? i - 1
      : e.key === "ArrowDown" ? i + 7
      : e.key === "ArrowUp" ? i - 7
      : e.key === "Home" ? i - col
      : e.key === "End" ? i - col + 6
      : null;
    if (next === null) return;
    e.preventDefault();
    const clamped = Math.min(grid.length - 1, Math.max(0, next));
    setFocusIdx(clamped);
    cellRefs.current[clamped]?.focus();
  };

  return (
    <div className="space-y-8">
      <section className="reveal space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">{c.eyebrow}</p>
          <PageTitle>{c.title}</PageTitle>
          <p className="text-sm text-muted-foreground">{c.intro}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="min-w-44 text-xl font-semibold tracking-tight">
              {monthTitle}
            </h2>
            <div className="inline-flex items-center gap-1">
              <Button variant="outline" size="icon" className="size-11" onClick={() => shiftMonth(-1)}>
                <ChevronLeft className="size-4" />
                <span className="sr-only">{c.prevMonth}</span>
              </Button>
              <Button variant="outline" size="icon" className="size-11" onClick={() => shiftMonth(1)}>
                <ChevronRight className="size-4" />
                <span className="sr-only">{c.nextMonth}</span>
              </Button>
            </div>
          </div>
          <Button variant="ghost" className="gap-1.5" onClick={goToday}>
            <CalendarDays className="size-4" />
            {c.today}
          </Button>
        </div>
      </section>

      {dated.length === 0 ? (
        <div className="grid place-items-center rounded-xl border border-dashed border-border/60 bg-muted/30 px-6 py-16 text-center">
          <CalendarClock className="mb-3 size-8 text-muted-foreground" />
          <p className="text-sm font-medium">{c.emptyTitle}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">{c.emptyBody}</p>
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            <div className="grid grid-cols-7 border-b border-border/60 bg-muted/40">
              {weekdays.map((d) => (
                <div
                  key={d}
                  className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground"
                >
                  {d}
                </div>
              ))}
            </div>
            <div
              className="grid grid-cols-7"
              role="group"
              aria-label={fmt(c.gridLabel, { month: monthTitle })}
            >
              {grid.map((date, i) => {
                const k = dayKey(date);
                const dayItems = byDay.get(k) ?? [];
                const inMonth = date.getMonth() === month;
                const isToday = k === todayKey;
                return (
                  <button
                    key={i}
                    ref={(el) => {
                      cellRefs.current[i] = el;
                    }}
                    type="button"
                    tabIndex={i === activeIdx ? 0 : -1}
                    onFocus={() => setFocusIdx(i)}
                    onKeyDown={(e) => onGridKeyDown(e, i)}
                    onClick={() => dayItems.length > 0 && setSelectedKey(k)}
                    className={cn(
                      "min-h-24 border-b border-r border-border/40 p-1.5 text-left align-top transition last:border-r-0",
                      "[&:nth-child(7n)]:border-r-0",
                      inMonth ? "bg-card" : "bg-muted text-muted-foreground",
                      dayItems.length > 0 ? "cursor-pointer hover:bg-accent/40" : "cursor-default",
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-xs tabular-nums",
                          isToday && "bg-foreground text-background font-semibold",
                        )}
                      >
                        {date.getDate()}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {dayItems.slice(0, 3).map(({ it }) => (
                        <div
                          key={it.id}
                          className={cn(
                            "flex items-center gap-1 truncate rounded-sm px-1 py-0.5 text-xs leading-tight",
                            stageFill[it.stage],
                          )}
                        >
                          <StageGlyph stage={it.stage} size={12} />
                          <span className="sr-only">{t.stages[it.stage]}:</span>
                          <span className="truncate">{it.title}</span>
                        </div>
                      ))}
                      {dayItems.length > 3 && (
                        <p className="px-1 text-xs text-muted-foreground">
                          {fmt(c.more, { count: dayItems.length - 3 })}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">{c.timeline}</h2>
              <Badge variant="secondary">{dated.length}</Badge>
            </div>
            <ol className="space-y-3">
              {timeline.map(({ it, ts }) => {
                return (
                  <li
                    key={it.id}
                    className="flex items-center gap-4 rounded-lg border border-border/60 bg-card p-3"
                  >
                    <div className="flex w-20 shrink-0 flex-col items-center rounded-md bg-muted/50 py-1.5 text-center">
                      <span className="text-xs text-muted-foreground">
                        {f.date(ts, { month: "short" })}
                      </span>
                      <span className="text-lg font-semibold leading-none tabular-nums">
                        {new Date(ts).getDate()}
                      </span>
                      <span className="mt-0.5 text-xs text-muted-foreground">{fmtTime(ts)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{it.title}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <PlatformDot platform={it.platform} />
                        {platformMeta(it.platform).label}
                        <span aria-hidden>·</span>
                        <span>{t.formats[it.format]}</span>
                      </p>
                    </div>
                    <StageBadge stage={it.stage} />
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}

      <Sheet open={selectedKey !== null} onOpenChange={(open) => !open && setSelectedKey(null)}>
        {/* A flex column: the header stays put and only the list scrolls (min-h-0),
            padded so the first and last cards are never cut off. */}
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="shrink-0 border-b border-border/60 pr-12">
            <SheetTitle>{selected.length > 0 ? fmtDayLong(selected[0].ts) : c.day}</SheetTitle>
            <SheetDescription>
              {f.plural(selected.length, c.itemsOnDay)}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            <div className="space-y-3">
              {selected.map(({ it, ts }) => (
                <div key={it.id} className="rounded-lg border border-border/60 bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium">{it.title}</p>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{fmtTime(ts)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="gap-1 font-normal">
                      <PlatformDot platform={it.platform} />
                      {platformMeta(it.platform).label}
                    </Badge>
                    <Badge variant="secondary" className="font-normal">
                      {t.formats[it.format]}
                    </Badge>
                    <StageBadge stage={it.stage} />
                  </div>
                  {it.caption && (
                    <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">{it.caption}</p>
                  )}
                  {it.stage === "failed" && it.failureAmbiguous && (
                    <p className="mt-2 rounded-sm bg-warning-tint px-2 py-1.5 text-xs font-medium text-warning-ink">
                      {fmt(c.mayBeLive, { platform: platformMeta(it.platform).label })}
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
                      aria-label={fmt(c.viewPostOn, { platform: platformMeta(it.platform).label })}
                      className="mt-2 inline-block text-xs font-medium text-accent-ink underline underline-offset-2"
                    >
                      {c.viewPost}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
