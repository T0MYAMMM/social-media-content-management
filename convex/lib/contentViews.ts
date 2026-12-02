// Read helpers for the Pipeline board, the Calendar and Pulse. Pure (no Convex
// imports), tested in tests/content-views.test.ts; convex/contentViews.ts runs
// the index reads.
//
// Every view reads index ranges with a bound (`take`), never the whole table:
// a column reads up to `limit + 1` rows, a count stops past its cap, and a
// calendar range stops past its cap.

export type Stage = "ideation" | "production" | "scheduled" | "publishing" | "published" | "failed";
export type Platform = "instagram" | "threads";
export type BoardColumn = "ideation" | "production" | "scheduled" | "published";
export type SortField = "createdAt" | "scheduledAt" | "publishedAt";

export const PLATFORMS: readonly Platform[] = ["instagram", "threads"];
export const BOARD_COLUMNS: readonly BoardColumn[] = ["ideation", "production", "scheduled", "published"];

/** One index range a column reads, in the order the column shows it. */
export type Segment = { stage: Stage; field: SortField; order: "asc" | "desc" };

/**
 * What a Pipeline column shows, top to bottom:
 * - Ideation, Production: newest first.
 * - Scheduled: failed items first (latest due date first, they need a look),
 *   then the ones publishing now, then the queue, soonest first.
 * - Published: latest published first.
 */
export function columnSegments(column: BoardColumn): Segment[] {
  switch (column) {
    case "ideation":
      return [{ stage: "ideation", field: "createdAt", order: "desc" }];
    case "production":
      return [{ stage: "production", field: "createdAt", order: "desc" }];
    case "scheduled":
      return [
        { stage: "failed", field: "scheduledAt", order: "desc" },
        { stage: "publishing", field: "scheduledAt", order: "asc" },
        { stage: "scheduled", field: "scheduledAt", order: "asc" },
      ];
    case "published":
      return [{ stage: "published", field: "publishedAt", order: "desc" }];
  }
}

/** Cards a column loads at first and adds per "Load more". */
export const COLUMN_STEP = 20;
/** Most cards one column query returns. */
export const COLUMN_MAX = 500;
/** Column totals are exact up to this; past it the header shows "999+". */
export const COLUMN_COUNT_CAP = 999;

/** A column's requested size, clamped to 1..COLUMN_MAX (COLUMN_STEP by default). */
export function columnLimit(limit: number | undefined): number {
  const raw = Number.isFinite(limit) ? Math.floor(limit as number) : COLUMN_STEP;
  return Math.min(COLUMN_MAX, Math.max(1, raw));
}

/** The fields the views sort on. */
export type SortableRow = {
  _id: string;
  _creationTime: number;
  stage: Stage;
  createdAt: number;
  scheduledAt?: number;
  publishedAt?: number;
};

/** The row's value for `field`; a missing value sorts first, as it does in an index. */
export function sortKey(row: SortableRow, field: SortField): number {
  return row[field] ?? Number.NEGATIVE_INFINITY;
}

/**
 * Merge lists that were each read from an index in `order` (one per platform)
 * and keep the first `limit`. Ties fall back to creation time in the same order.
 */
export function mergeByField<T extends SortableRow>(
  lists: readonly (readonly T[])[],
  field: SortField,
  order: "asc" | "desc",
  limit: number,
): T[] {
  const dir = order === "asc" ? 1 : -1;
  return lists
    .flat()
    .sort((a, b) => dir * (sortKey(a, field) - sortKey(b, field) || a._creationTime - b._creationTime))
    .slice(0, limit);
}

/**
 * Search hits in the order given (title hits before caption hits), without
 * duplicates, up to `limit`. `hasMore` when more distinct hits were read.
 */
export function mergeSearchHits<T extends { _id: string }>(
  lists: readonly (readonly T[])[],
  limit: number,
): { items: T[]; hasMore: boolean } {
  const seen = new Set<string>();
  const items: T[] = [];
  for (const list of lists) {
    for (const row of list) {
      if (seen.has(row._id)) continue;
      seen.add(row._id);
      items.push(row);
    }
  }
  return { items: items.slice(0, limit), hasMore: items.length > limit };
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

/** The Calendar's status filter. "scheduled" includes items publishing right now. */
export type CalendarStatus = "all" | "scheduled" | "published" | "failed";
export const CALENDAR_STATUSES: readonly CalendarStatus[] = ["all", "scheduled", "published", "failed"];

/** The stages a Calendar status filter shows. */
export function calendarStages(status: CalendarStatus | undefined): Stage[] {
  switch (status) {
    case "scheduled":
      return ["scheduled", "publishing"];
    case "published":
      return ["published"];
    case "failed":
      return ["failed"];
    default:
      return ["scheduled", "publishing", "failed", "published"];
  }
}

/** The field that places a stage on the Calendar: published items by when they went out. */
export function calendarField(stage: Stage): "scheduledAt" | "publishedAt" {
  return stage === "published" ? "publishedAt" : "scheduledAt";
}

/** When an item sits on the Calendar, or null when it has no date there. */
export function eventTs(row: Pick<SortableRow, "stage" | "scheduledAt" | "publishedAt">): number | null {
  if (row.stage === "published") return row.publishedAt ?? null;
  if (row.stage === "scheduled" || row.stage === "publishing" || row.stage === "failed") {
    return row.scheduledAt ?? null;
  }
  return null;
}

/** Calendar rows by time, earliest first (ties: older item first). */
export function sortByEventTs<T extends SortableRow>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => (eventTs(a) ?? 0) - (eventTs(b) ?? 0) || a._creationTime - b._creationTime,
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longest range a Calendar query reads: a six-week month grid plus slack. */
export const MAX_RANGE_MS = 62 * DAY_MS;
/** Most events the month grid loads; past it the page says the month is busier. */
export const MONTH_EVENT_CAP = 2000;
/** Most items the day panel lists. */
export const DAY_ITEM_CAP = 200;

/** True for a range the Calendar may read: [start, end), end after start, at most MAX_RANGE_MS. */
export function isValidRange(start: number, end: number): boolean {
  return Number.isFinite(start) && Number.isFinite(end) && end > start && end - start <= MAX_RANGE_MS;
}
