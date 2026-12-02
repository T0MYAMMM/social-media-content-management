"use client";

import * as React from "react";
import { CalendarClock, ChevronDown } from "lucide-react";
import { enUS, id as idLocale } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  clampToMin,
  ceilToStep,
  dayPeriodLabels,
  hourLabel,
  hourOptions,
  minuteOptions,
  uses12HourClock,
  withTime,
} from "@/lib/date-time-picker";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

/** Time a fresh pick starts at when the field is empty and the day is not today. */
const DEFAULT_HOUR = 9;

/** The current time; read in event handlers only, never during render. */
const currentTime = () => Date.now();

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/**
 * A compact trigger that opens a calendar plus hour and minute columns.
 * The clock follows the UI locale (12 h for English, 24 h for Indonesian).
 * `value` and `min` are epoch ms in the browser's timezone; `hint` (usually
 * the timezone) sits inline next to the trigger and describes it.
 */
export function DateTimePicker({
  id,
  value,
  onChange,
  min,
  minuteStep = 5,
  hint,
  disabled = false,
  className,
}: {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Earliest allowed moment; earlier days and times are disabled. */
  min?: number;
  minuteStep?: number;
  hint?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const { t, f, locale } = useI18n();
  const d = t.dateTimePicker;
  const hintId = React.useId();
  const [open, setOpen] = React.useState(false);
  // Mount time: the day the time columns act on before a date is picked.
  const [fallbackTs] = React.useState(() => min ?? Date.now());
  const [month, setMonth] = React.useState<Date>(() => new Date(value ?? fallbackTs));

  const twelveHour = React.useMemo(() => uses12HourClock(f.tag), [f.tag]);
  const periods = React.useMemo(() => dayPeriodLabels(f.tag), [f.tag]);
  const selected = value === null ? null : new Date(value);

  const commit = (ts: number) => onChange(clampToMin(ts, min, minuteStep));

  /** The day the time columns act on: the selected one, else today (or the first allowed day). */
  const activeDay = () => selected ?? new Date(fallbackTs);
  const setTime = (hours: number, minutes: number) => commit(withTime(activeDay(), hours, minutes));

  const pickDay = (day: Date | undefined) => {
    if (!day) return;
    if (selected) return commit(withTime(day, selected.getHours(), selected.getMinutes()));
    commit(withTime(day, DEFAULT_HOUR, 0));
  };

  const pickToday = () => {
    const now = currentTime();
    const today = new Date(now);
    setMonth(today);
    commit(selected ? withTime(today, selected.getHours(), selected.getMinutes()) : ceilToStep(now, minuteStep));
  };

  const hours = selected?.getHours() ?? null;
  const minutes = selected?.getMinutes() ?? null;
  const pm = (hours ?? new Date(fallbackTs).getHours()) >= 12;
  const minDay = min === undefined ? undefined : startOfDay(min);

  /** True when `h:m` on the active day is earlier than `min`. */
  const beforeMin = (h: number, m: number) => min !== undefined && withTime(activeDay(), h, m) < min;

  const label = selected
    ? f.dateTime(selected, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : d.placeholder;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setMonth(new Date(value ?? fallbackTs));
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
            className={cn("h-11 justify-start gap-2 px-3 font-medium has-[>svg]:px-3", !selected && "text-muted-foreground")}
          >
            <CalendarClock aria-hidden className="text-muted-foreground" />
            <span className="tabular-nums">{label}</span>
            <ChevronDown aria-hidden className="ml-1 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] overflow-hidden p-0">
          <div className="flex flex-col sm:flex-row">
            <Calendar
              mode="single"
              required
              fixedWeeks
              selected={selected ?? undefined}
              onSelect={pickDay}
              month={month}
              onMonthChange={setMonth}
              disabled={minDay ? { before: minDay } : undefined}
              locale={locale === "id" ? idLocale : enUS}
              className="mx-auto"
            />
            <div
              className={cn(
                "flex flex-col border-t border-border sm:border-t-0 sm:border-l",
                twelveHour ? "sm:w-48" : "sm:w-[8.5rem]",
              )}
            >
              <div className="flex items-center justify-between gap-3 px-3 pt-3 pb-2 text-xs">
                <span className="font-medium text-muted-foreground">{d.time}</span>
                {selected && (
                  <span className="font-semibold tabular-nums">
                    {f.time(selected, { hour: "numeric", minute: "2-digit" })}
                  </span>
                )}
              </div>
              <div className="relative h-40 sm:h-auto sm:flex-1">
                <div className="flex h-full gap-1 px-2 pb-2 sm:absolute sm:inset-0">
                  <TimeColumn
                    label={d.hour}
                    options={hourOptions(twelveHour, pm).map((h) => ({
                      value: h,
                      label: hourLabel(h, twelveHour),
                      disabled: beforeMin(h, 59),
                    }))}
                    selected={hours}
                    open={open}
                    onPick={(h) => setTime(h, minutes ?? 0)}
                  />
                  <TimeColumn
                    label={d.minute}
                    options={minuteOptions(minuteStep, minutes ?? undefined).map((m) => ({
                      value: m,
                      label: String(m).padStart(2, "0"),
                      disabled: beforeMin(hours ?? 23, m),
                    }))}
                    selected={minutes}
                    open={open}
                    onPick={(m) => setTime(hours ?? DEFAULT_HOUR, m)}
                  />
                  {twelveHour && (
                    <TimeColumn
                      label={d.period}
                      options={periods.map((p, i) => ({
                        value: i,
                        label: p,
                        disabled: beforeMin(i === 0 ? 11 : 23, 59),
                      }))}
                      selected={hours === null ? null : pm ? 1 : 0}
                      open={open}
                      onPick={(i) => {
                        const h = hours ?? DEFAULT_HOUR;
                        setTime((h % 12) + (i === 1 ? 12 : 0), minutes ?? 0);
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!selected}
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              {d.clear}
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={pickToday}>
                {d.today}
              </Button>
              <Button type="button" size="sm" onClick={() => setOpen(false)}>
                {t.common.done}
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {hint ? (
        <span id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/** One scrollable column of time parts; the chosen one is kept centred in view. */
function TimeColumn({
  label,
  options,
  selected,
  open,
  onPick,
}: {
  label: string;
  options: { value: number; label: string; disabled: boolean }[];
  selected: number | null;
  open: boolean;
  onPick: (value: number) => void;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>("[aria-pressed=true]");
    // Scroll only this column (scrollIntoView would also move the page).
    if (list && el) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2;
  }, [open, selected]);

  return (
    <div
      ref={listRef}
      role="group"
      aria-label={label}
      className="relative flex min-w-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {options.map((o) => {
        const active = o.value === selected;
        return (
          <Button
            key={o.value}
            type="button"
            variant={active ? "default" : "ghost"}
            size="sm"
            aria-pressed={active}
            disabled={o.disabled}
            onClick={() => onPick(o.value)}
            className={cn(
              "h-8 w-full shrink-0 px-0 tabular-nums",
              !active && "font-normal",
              "disabled:bg-transparent disabled:shadow-none",
            )}
          >
            {o.label}
          </Button>
        );
      })}
    </div>
  );
}
