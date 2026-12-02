// Pure helpers for the DateTimePicker (components/shared/date-time-picker.tsx).
// All times are wall-clock values in the browser's timezone, stored as epoch ms.

const MINUTE_MS = 60_000;

/** True when `localeTag` writes times on a 12-hour clock ("en" -> true, "id-ID" -> false). */
export function uses12HourClock(localeTag: string): boolean {
  const cycle = new Intl.DateTimeFormat(localeTag, { hour: "numeric" }).resolvedOptions().hourCycle;
  return cycle === "h11" || cycle === "h12";
}

/** The locale's AM and PM labels, e.g. ["AM", "PM"] for "en". */
export function dayPeriodLabels(localeTag: string): [string, string] {
  const label = (hour: number) =>
    new Intl.DateTimeFormat(localeTag, { hour: "numeric", hour12: true })
      .formatToParts(new Date(2026, 0, 1, hour))
      .find((part) => part.type === "dayPeriod")?.value ?? (hour < 12 ? "AM" : "PM");
  return [label(9), label(21)];
}

/** `day`'s calendar date at `hours:minutes` (local), as epoch ms. */
export function withTime(day: Date, hours: number, minutes: number): number {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0).getTime();
}

/** Round `ts` up to the next whole `step`-minute mark (seconds dropped). */
export function ceilToStep(ts: number, step: number): number {
  const stepMs = step * MINUTE_MS;
  return Math.ceil(ts / stepMs) * stepMs;
}

/** `ts`, or the first `step` mark at or after `min` when `ts` is earlier than it. */
export function clampToMin(ts: number, min: number | undefined, step: number): number {
  return min !== undefined && ts < min ? ceilToStep(min, step) : ts;
}

/** Minutes offered in the picker: every `step`, plus `current` when it falls between steps. */
export function minuteOptions(step: number, current?: number): number[] {
  const list: number[] = [];
  for (let m = 0; m < 60; m += step) list.push(m);
  if (current !== undefined && !list.includes(current)) list.push(current);
  return list.sort((a, b) => a - b);
}

/** Hours (0-23) shown in the hour column: all 24, or the 12 of the current half of the day. */
export function hourOptions(twelveHour: boolean, pm: boolean): number[] {
  if (!twelveHour) return Array.from({ length: 24 }, (_, h) => h);
  return Array.from({ length: 12 }, (_, i) => (pm ? 12 : 0) + i);
}

/** How an hour (0-23) is written in the hour column. */
export function hourLabel(hour: number, twelveHour: boolean): string {
  return twelveHour ? String(hour % 12 || 12) : String(hour).padStart(2, "0");
}
