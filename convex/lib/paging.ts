// Numbered pages for Convex list queries. Pure (no Convex imports), tested in
// tests/paging.test.ts.
//
// Convex has no OFFSET, so a page is read as: walk the best index newest first,
// keep the rows that match the filters, stop after PAGE_SCAN_CAP + 1 matches,
// then slice the page out and report the count. Any page can be opened directly
// and the total is exact up to the cap; past it `capped: true` and only the
// newest PAGE_SCAN_CAP matches are reachable (narrowing the filters finds older
// ones). The audit log (audit.ts) works the same way.

/** Most matches a page query keeps, and so the largest exact total. */
export const PAGE_SCAN_CAP = 1000;
/** Most rows a query reads when a filter cannot use an index (text search). */
export const PAGE_SCAN_LIMIT = 1000;
/** Page sizes the app's lists offer, and the default. */
export const PAGE_SIZES = [10, 20, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type PageWindow = { page: number; pageSize: number; start: number; end: number };

/** One page of a list, with what the numbered page bar needs. */
export type Page<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** More rows exist than the query looked at; the total is a lower bound. */
  capped: boolean;
};

/** Normalise page/pageSize and return the slice to read: [start, end). */
export function pageWindow(
  page: number | undefined,
  pageSize: number | undefined,
  { defaultSize = DEFAULT_PAGE_SIZE, maxSize = MAX_PAGE_SIZE }: { defaultSize?: number; maxSize?: number } = {},
): PageWindow {
  const rawSize = Number.isFinite(pageSize) ? (pageSize as number) : defaultSize;
  const size = Math.min(maxSize, Math.max(1, Math.floor(rawSize)));
  const p = Number.isFinite(page) ? Math.max(1, Math.floor(page as number)) : 1;
  const start = (p - 1) * size;
  return { page: p, pageSize: size, start, end: start + size };
}

/** Totals for the page bar. `capped` means there are more than `cap` matches. */
export function pageTotals(matched: number, pageSize: number, cap: number = PAGE_SCAN_CAP) {
  const capped = matched > cap;
  const total = Math.min(matched, cap);
  return { total, capped, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * The page out of `matches` (newest first, at most cap + 1 of them).
 * `scanCapped` marks a walk that stopped at its row limit before the end.
 */
export function slicePage<T>(
  matches: readonly T[],
  win: PageWindow,
  { cap = PAGE_SCAN_CAP, scanCapped = false }: { cap?: number; scanCapped?: boolean } = {},
): Page<T> {
  const { total, capped, totalPages } = pageTotals(matches.length, win.pageSize, cap);
  return {
    items: matches.slice(win.start, Math.min(win.end, total)),
    page: win.page,
    pageSize: win.pageSize,
    total,
    totalPages,
    capped: capped || scanCapped,
  };
}

/**
 * Walk `rows` in order and keep those that pass `keep`, stopping after
 * cap + 1 matches or after `scanLimit` rows read. Used when a filter cannot be
 * expressed as an index range (text search), so reads stay bounded.
 */
export async function collectMatches<T>(
  rows: AsyncIterable<T>,
  keep: (row: T) => boolean,
  { cap = PAGE_SCAN_CAP, scanLimit = PAGE_SCAN_LIMIT }: { cap?: number; scanLimit?: number } = {},
): Promise<{ matches: T[]; scanCapped: boolean }> {
  const matches: T[] = [];
  let read = 0;
  for await (const row of rows) {
    if (read >= scanLimit) return { matches, scanCapped: true };
    read++;
    if (keep(row)) {
      matches.push(row);
      if (matches.length > cap) break;
    }
  }
  return { matches, scanCapped: false };
}

/**
 * Cap for count badges (Inbox chips, unread summary): shown as "99+". These
 * queries re-run on every write to their table, so they read at most
 * COUNT_BADGE_CAP + 1 rows each instead of a full page scan.
 */
export const COUNT_BADGE_CAP = 99;

/** A count read with `take(cap + 1)`: the number, capped, and whether there are more. */
export function cappedCount(rows: number, cap: number = PAGE_SCAN_CAP): { count: number; capped: boolean } {
  return { count: Math.min(rows, cap), capped: rows > cap };
}

/** The search box text, trimmed and lower-cased ("" when there is nothing to search). */
export function searchText(query: string | undefined): string {
  return (query ?? "").trim().toLowerCase().slice(0, 200);
}

/** True when `text` appears in the fields joined by spaces (case-insensitive). */
export function matchesText(fields: readonly string[], text: string): boolean {
  if (!text) return true;
  return fields.join(" ").toLowerCase().includes(text);
}
