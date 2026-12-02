// UTC calendar days as YYYYMMDD numbers (the key for daily rollup rows).
// Pure (no Convex imports), tested in tests/days.test.ts.

const DAY_MS = 86_400_000;

/** The UTC day of `ts` as YYYYMMDD, e.g. 20261202. */
export function utcDay(ts: number): number {
  const d = new Date(ts);
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

/** Midnight UTC (ms) of a YYYYMMDD day. */
export function dayStartMs(day: number): number {
  return Date.UTC(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100);
}

/** `day` moved by `n` days (negative goes back). */
export function addDays(day: number, n: number): number {
  return utcDay(dayStartMs(day) + n * DAY_MS);
}

/** "2026-12-02" for 20261202. */
export function dayToIso(day: number): string {
  return new Date(dayStartMs(day)).toISOString().slice(0, 10);
}

/** The first day of `day`'s month, e.g. 20261201. */
export function monthStart(day: number): number {
  return Math.floor(day / 100) * 100 + 1;
}

/** The `days` days ending with (and including) `lastDay`, oldest first. */
export function dayList(lastDay: number, days: number): number[] {
  const out: number[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(addDays(lastDay, -i));
  return out;
}
