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
/**
 * Most matches a column search returns. Search results come back by relevance,
 * so they cannot be cursor-paged; past this the column asks for a narrower search.
 */
export const COLUMN_SEARCH_MAX = 200;
/**
 * Column totals (and the Pulse tiles) are exact up to this; past it they show
 * "99+", like the other count badges. A count reads at most this + 1 rows.
 */
export const COLUMN_COUNT_CAP = 99;

/** A column search's requested size, clamped to 1..COLUMN_SEARCH_MAX (COLUMN_STEP by default). */
export function columnLimit(limit: number | undefined): number {
  const raw = Number.isFinite(limit) ? Math.floor(limit as number) : COLUMN_STEP;
  return Math.min(COLUMN_SEARCH_MAX, Math.max(1, raw));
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

/** The words of a search, lower-cased, without duplicates ("seed 07" -> ["seed", "07"]). */
export function searchTerms(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/\s+/).filter(Boolean))];
}

/**
 * True when every search term appears in the title or the caption. The search
 * index matches any of the words, so multi-word searches are narrowed with this.
 */
export function matchesAllTerms(row: { title?: string; caption?: string }, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = `${row.title ?? ""}\n${row.caption ?? ""}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/**
 * Search hits in the order given (title hits before caption hits), without
 * duplicates, keeping only rows with every term of `text`, up to `limit`.
 * `hasMore` when more distinct matches were read.
 */
export function mergeSearchHits<T extends { _id: string; title?: string; caption?: string }>(
  lists: readonly (readonly T[])[],
  limit: number,
  text = "",
): { items: T[]; hasMore: boolean } {
  const terms = searchTerms(text);
  const seen = new Set<string>();
  const items: T[] = [];
  for (const list of lists) {
    for (const row of list) {
      if (seen.has(row._id)) continue;
      seen.add(row._id);
      if (matchesAllTerms(row, terms)) items.push(row);
    }
  }
  return { items: items.slice(0, limit), hasMore: items.length > limit };
}

// ---------------------------------------------------------------------------
// Cursor pages (Pipeline columns, Studio drafts)
// ---------------------------------------------------------------------------

/**
 * One ordered run of a cursor-paged view: the rows of `stages` (both
 * platforms, unless filtered) merged by `field`, then by creation time.
 */
export type Lane = { stages: readonly Stage[]; field: SortField; order: "asc" | "desc" };

/** A column's lanes: one per segment, read one after the other. */
export function columnLanes(column: BoardColumn): Lane[] {
  return columnSegments(column).map(({ stage, field, order }) => ({ stages: [stage], field, order }));
}

/** Studio's drafts: everything not published yet, newest first. */
export const DRAFT_LANES: readonly Lane[] = [
  { stages: ["ideation", "production", "scheduled", "publishing", "failed"], field: "createdAt", order: "desc" },
];

/** Most rows a pinned page (one with an end cursor) returns, however many were added inside it. */
export const PINNED_PAGE_MAX = 200;

/** A place in a paged view: lane index, the row's sort value (null when missing) and creation time. */
export type Position = { lane: number; value: number | null; ct: number };

/** The row's place in lane `lane`. */
export function positionOf(row: SortableRow, lane: number, field: SortField): Position {
  return { lane, value: row[field] ?? null, ct: row._creationTime };
}

export function encodeCursor(pos: Position): string {
  return JSON.stringify([pos.lane, pos.value, pos.ct]);
}

/** The position a cursor names, or null (start from the top) when it is empty or unreadable. */
export function decodeCursor(cursor: string | null | undefined, laneCount: number): Position | null {
  if (!cursor) return null;
  try {
    const raw: unknown = JSON.parse(cursor);
    if (!Array.isArray(raw) || raw.length !== 3) return null;
    const [lane, value, ct] = raw as unknown[];
    if (!Number.isInteger(lane) || (lane as number) < 0 || (lane as number) >= laneCount) return null;
    if (value !== null && typeof value !== "number") return null;
    if (typeof ct !== "number" || !Number.isFinite(ct)) return null;
    return { lane: lane as number, value: value as number | null, ct };
  } catch {
    return null;
  }
}

/** True when `row`, in lane `lane`, comes after `pos` in the view's order. */
export function comesAfter(row: SortableRow, lane: number, lanes: readonly Lane[], pos: Position): boolean {
  if (lane !== pos.lane) return lane > pos.lane;
  const { field, order } = lanes[lane];
  const rowKey = sortKey(row, field);
  const posKey = pos.value ?? Number.NEGATIVE_INFINITY;
  // Two missing values compare equal (-Infinity - -Infinity is NaN, which falls through).
  const diff = rowKey - posKey || row._creationTime - pos.ct;
  return order === "asc" ? diff > 0 : diff < 0;
}

/** Rows read for a page, each with the lane it came from, in view order. */
export type LaneRow<T> = { row: T; lane: number };

/**
 * The page out of rows read in view order after the start cursor. An open page
 * (no end cursor) keeps `numItems` and continues after its last row; a pinned
 * page keeps every row up to and including `end` (at most PINNED_PAGE_MAX), so
 * rows added inside it while it is on screen are not skipped.
 */
export function takePage<T extends SortableRow>(
  read: readonly LaneRow<T>[],
  lanes: readonly Lane[],
  numItems: number,
  { cursor, end }: { cursor: string | null; end: Position | null },
): { page: T[]; isDone: boolean; continueCursor: string } {
  if (end) {
    const kept = read.filter((r) => !comesAfter(r.row, r.lane, lanes, end)).slice(0, PINNED_PAGE_MAX);
    return { page: kept.map((r) => r.row), isDone: false, continueCursor: encodeCursor(end) };
  }
  const kept = read.slice(0, numItems);
  const last = kept.at(-1);
  return {
    page: kept.map((r) => r.row),
    isDone: read.length <= numItems,
    continueCursor: last ? encodeCursor(positionOf(last.row, last.lane, lanes[last.lane].field)) : (cursor ?? ""),
  };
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
/** The Agenda's total is exact up to this ("200+" past it); each page reads at most this + 1 rows. */
export const AGENDA_CAP = 200;

/** True for a range the Calendar may read: [start, end), end after start, at most MAX_RANGE_MS. */
export function isValidRange(start: number, end: number): boolean {
  return Number.isFinite(start) && Number.isFinite(end) && end > start && end - start <= MAX_RANGE_MS;
}
