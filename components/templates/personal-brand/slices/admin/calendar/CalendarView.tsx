"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";

import { api } from "@/convex/_generated/api";
import { CALENDAR_STATUSES, MONTH_EVENT_CAP, type CalendarStatus } from "@/convex/lib/contentViews";
import type { Platform, Stage } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { EmptyState } from "@/components/templates/_shared/ui/empty-state";
import { useCanEdit } from "@/hooks/use-me";
import { useLastResult, useListParams } from "@/hooks/use-list-params";
import { dayKey, gridRange, monthGrid, monthParam, parseMonth } from "@/lib/calendar";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { PLATFORMS, platformMeta, stageFill } from "../pipeline/shared";
import { CalendarAgenda } from "./CalendarAgenda";
import { CalendarDayPanel } from "./CalendarDayPanel";

/** A Sunday, so index 0..6 gives Sunday..Saturday for the weekday header. */
const FIRST_SUNDAY = new Date(2026, 0, 4);
/** Events a day cell shows before "+N more". */
const CELL_EVENTS = 3;

type MonthEvent = { _id: string; title: string; stage: Stage; ts: number };

/* -------------------------------------------------------------------------- */

export function CalendarView() {
  const { t, f } = useI18n();
  const c = t.calendar;
  const canEdit = useCanEdit();

  // Month, view, filters and the Agenda page live in the URL
  // (?month=2026-12&view=agenda&platform=&status=&page=&size=).
  const { page, pageSize, get, set } = useListParams();
  const [today] = React.useState(() => new Date());
  const monthValue = get("month");
  const viewDate = React.useMemo(() => parseMonth(monthValue, today), [monthValue, today]);
  const view = get("view") === "agenda" ? "agenda" : "month";
  const platform = PLATFORMS.find((p) => p.key === get("platform"))?.key as Platform | undefined;
  const statusParam = CALENDAR_STATUSES.find((s) => s === get("status")) ?? "all";
  const status = statusParam === "all" ? undefined : (statusParam as Exclude<CalendarStatus, "all">);

  const [selectedDay, setSelectedDay] = React.useState<Date | null>(null);
  const weekdays = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        f.date(new Date(2026, 0, FIRST_SUNDAY.getDate() + i), { weekday: "short" }),
      ),
    [f],
  );
  const monthTitle = f.date(viewDate, { month: "long", year: "numeric" });

  // The month grid loads the visible range (first to last grid day) from the server.
  const grid = React.useMemo(() => monthGrid(viewDate), [viewDate]);
  const range = React.useMemo(() => gridRange(viewDate), [viewDate]);
  const monthResult = useQuery(
    api.contentViews.calendarRange,
    view === "month" ? { ...range, platform, status } : "skip",
  );
  const shownMonth = useLastResult(monthResult);

  const byDay = React.useMemo(() => {
    const map = new Map<string, MonthEvent[]>();
    for (const ev of shownMonth?.events ?? []) {
      const k = dayKey(ev.ts);
      const arr = map.get(k);
      if (arr) arr.push(ev);
      else map.set(k, [ev]);
    }
    return map;
  }, [shownMonth]);

  const month = viewDate.getMonth();
  const todayKey = dayKey(today);

  const [focusIdx, setFocusIdx] = React.useState<number | null>(null);
  const shiftMonth = (delta: number) => {
    setFocusIdx(null);
    set({ month: monthParam(new Date(viewDate.getFullYear(), viewDate.getMonth() + delta, 1)) });
  };
  const goToday = () => {
    setFocusIdx(null);
    set({ month: "" });
  };

  // Roving tabindex: the grid is one Tab stop; arrow keys move between days.
  const cellRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const defaultIdx = React.useMemo(() => {
    const todayIdx = grid.findIndex((d) => dayKey(d) === todayKey);
    return todayIdx >= 0 ? todayIdx : grid.findIndex((d) => d.getMonth() === month);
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
          <div data-tour="calendar.month" className="flex flex-wrap items-center gap-3">
            <h2 className="min-w-44 text-xl font-semibold tracking-tight">{monthTitle}</h2>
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
            <Button variant="ghost" className="gap-1.5" onClick={goToday}>
              <CalendarDays className="size-4" />
              {c.today}
            </Button>
          </div>
          <div
            role="group"
            data-tour="calendar.views"
            aria-label={c.viewLabel}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-1"
          >
            {(["month", "agenda"] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? "default" : "ghost"}
                aria-pressed={view === v}
                className="h-9 px-3"
                onClick={() => set({ view: v === "month" ? "" : v })}
              >
                {v === "month" ? c.viewMonth : c.viewAgenda}
              </Button>
            ))}
          </div>
        </div>

        <div data-tour="calendar.filters" className="flex flex-wrap items-center gap-3">
          <Select value={platform ?? "all"} onValueChange={(v) => set({ platform: v })}>
            <SelectTrigger className="w-[170px]" aria-label={c.platformLabel}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{c.allPlatforms}</SelectItem>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {platformMeta(p.key).label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusParam} onValueChange={(v) => set({ status: v })}>
            <SelectTrigger className="w-[170px]" aria-label={c.statusLabel}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CALENDAR_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "all" ? c.allStatuses : t.stages[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {view === "agenda" ? (
        <CalendarAgenda
          viewDate={viewDate}
          monthTitle={monthTitle}
          platform={platform}
          status={status}
          page={page}
          pageSize={pageSize}
          set={set}
        />
      ) : (
        <div className="space-y-3">
          {shownMonth?.capped && (
            <p className="text-sm text-muted-foreground">
              {fmt(c.monthCapped, { month: monthTitle, count: f.number(MONTH_EVENT_CAP) })}
            </p>
          )}
          {shownMonth && shownMonth.events.length === 0 && (
            <EmptyState
              size="compact"
              title={fmt(c.agendaEmptyTitle, { month: monthTitle })}
              description={c.agendaEmptyBody}
              cta={{ label: t.emptyStates.calendar.cta, href: "/dashboard/admin/studio" }}
              canAct={canEdit}
              hint={t.emptyStates.calendar.hint}
            />
          )}
          <div data-tour="calendar.grid" className="overflow-hidden rounded-xl border border-border/60 bg-card">
            <div className="grid grid-cols-7 border-b border-border/60 bg-muted/40">
              {weekdays.map((d) => (
                <div key={d} className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground">
                  {d}
                </div>
              ))}
            </div>
            <div
              className={cn("grid grid-cols-7", monthResult === undefined && "opacity-70")}
              role="group"
              aria-label={fmt(c.gridLabel, { month: monthTitle })}
              aria-busy={monthResult === undefined}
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
                    onClick={() => dayItems.length > 0 && setSelectedDay(date)}
                    className={cn(
                      "min-h-24 min-w-0 border-b border-r border-border/40 p-1.5 text-left align-top transition last:border-r-0",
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
                      {dayItems.slice(0, CELL_EVENTS).map((ev) => (
                        <div
                          key={ev._id}
                          className={cn(
                            "flex items-center gap-1 truncate rounded-sm px-1 py-0.5 text-xs leading-tight",
                            stageFill[ev.stage],
                          )}
                        >
                          <StageGlyph stage={ev.stage} size={12} />
                          <span className="sr-only">{t.stages[ev.stage]}:</span>
                          <span className="truncate">{ev.title}</span>
                        </div>
                      ))}
                      {dayItems.length > CELL_EVENTS && (
                        <p className="px-1 text-xs font-medium text-muted-foreground">
                          {fmt(c.more, { count: f.number(dayItems.length - CELL_EVENTS) })}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <CalendarDayPanel day={selectedDay} platform={platform} status={status} onClose={() => setSelectedDay(null)} />
    </div>
  );
}
