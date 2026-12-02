// Calendar dates on the client: the month in the URL, the six-week grid and
// the time ranges the Calendar asks the server for. All in the viewer's local
// time. Tested in tests/calendar.test.ts.

/** "2026-12" for December 2026 (the `month` URL parameter). */
export function monthParam(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The first day of the month in `value` ("YYYY-MM"), or of `fallback`'s month when it is missing or invalid. */
export function parseMonth(value: string | undefined, fallback: Date): Date {
  const m = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  const year = m ? Number(m[1]) : NaN;
  const month = m ? Number(m[2]) : NaN;
  if (m && year >= 1970 && year <= 9999 && month >= 1 && month <= 12) return new Date(year, month - 1, 1);
  return new Date(fallback.getFullYear(), fallback.getMonth(), 1);
}

/** The 42 days (six weeks, Sunday first) the month grid shows for `viewDate`'s month. */
export function monthGrid(viewDate: Date): Date[] {
  const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  return Array.from(
    { length: 42 },
    (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay() + i),
  );
}

export type TimeRange = { start: number; end: number };

/** [first grid day, day after the last grid day) as timestamps. */
export function gridRange(viewDate: Date): TimeRange {
  const grid = monthGrid(viewDate);
  const last = grid[grid.length - 1];
  return { start: grid[0].getTime(), end: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).getTime() };
}

/** [first of the month, first of the next month) as timestamps. */
export function monthRange(viewDate: Date): TimeRange {
  const y = viewDate.getFullYear();
  const m = viewDate.getMonth();
  return { start: new Date(y, m, 1).getTime(), end: new Date(y, m + 1, 1).getTime() };
}

/** [midnight, next midnight) of `date`'s day. Days are 23 or 25 hours on DST changes. */
export function dayRange(date: Date): TimeRange {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  return { start: new Date(y, m, d).getTime(), end: new Date(y, m, d + 1).getTime() };
}

/** A key for the local day of a date or timestamp. */
export function dayKey(value: Date | number): string {
  const d = typeof value === "number" ? new Date(value) : value;
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Rows grouped by local day, keeping their order (rows should already be sorted by time). */
export function groupByDay<T>(rows: readonly T[], ts: (row: T) => number): { key: string; ts: number; rows: T[] }[] {
  const groups: { key: string; ts: number; rows: T[] }[] = [];
  for (const row of rows) {
    const key = dayKey(ts(row));
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(row);
    else groups.push({ key, ts: ts(row), rows: [row] });
  }
  return groups;
}
