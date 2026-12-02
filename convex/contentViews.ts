import { ConvexError, v } from "convex/values";
import { paginationOptsValidator, type IndexRange, type PaginationResult } from "convex/server";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";
import { COUNT_BADGE_CAP, cappedCount, pageWindow, searchText, slicePage } from "./lib/paging";
import {
  AGENDA_CAP,
  BOARD_COLUMNS,
  COLUMN_COUNT_CAP,
  DAY_ITEM_CAP,
  DRAFT_LANES,
  MONTH_EVENT_CAP,
  PINNED_PAGE_MAX,
  PLATFORMS,
  calendarField,
  calendarStages,
  columnLanes,
  columnLimit,
  columnSegments,
  decodeCursor,
  eventTs,
  isValidRange,
  mergeByField,
  mergeSearchHits,
  sortByEventTs,
  takePage,
  type BoardColumn,
  type CalendarStatus,
  type Lane,
  type LaneRow,
  type Platform,
  type Position,
  type Segment,
  type SortField,
  type Stage,
} from "./lib/contentViews";

// Read-only views over contentItems for the Pipeline board, the Calendar and
// Pulse. Each one reads bounded index ranges (see lib/contentViews.ts), so they
// hold up with thousands of items. Writes stay in content.ts.

type Item = Doc<"contentItems">;
type Range = { start: number; end: number };

const COLUMN = v.union(
  v.literal("ideation"),
  v.literal("production"),
  v.literal("scheduled"),
  v.literal("published"),
);
const CALENDAR_STATUS = v.union(v.literal("all"), v.literal("scheduled"), v.literal("published"), v.literal("failed"));

const platformsFor = (platform: Platform | undefined): readonly Platform[] => (platform ? [platform] : PLATFORMS);

/** One platform's rows of one stage, ordered by `field`, optionally inside [start, end). */
function stageRows(
  ctx: QueryCtx,
  platform: Platform,
  stage: Stage,
  field: Segment["field"],
  order: Segment["order"],
  range?: Range,
) {
  const table = ctx.db.query("contentItems");
  if (field === "createdAt") {
    return table
      .withIndex("by_platform_stage_createdAt", (q) => q.eq("platform", platform).eq("stage", stage))
      .order(order);
  }
  if (field === "scheduledAt") {
    return table
      .withIndex("by_platform_stage_scheduledAt", (q) => {
        const base = q.eq("platform", platform).eq("stage", stage);
        return range ? base.gte("scheduledAt", range.start).lt("scheduledAt", range.end) : base;
      })
      .order(order);
  }
  return table
    .withIndex("by_platform_stage_publishedAt", (q) => {
      const base = q.eq("platform", platform).eq("stage", stage);
      return range ? base.gte("publishedAt", range.start).lt("publishedAt", range.end) : base;
    })
    .order(order);
}

// ---------------------------------------------------------------------------
// Cursor pages: rows after a position, read lane by lane
// ---------------------------------------------------------------------------

const INDEX_BY_FIELD = {
  createdAt: "by_platform_stage_createdAt",
  scheduledAt: "by_platform_stage_scheduledAt",
  publishedAt: "by_platform_stage_publishedAt",
} as const;

/** The index range builder after `platform` and `stage`, typed loosely so one helper serves all three indexes. */
type SortRange = {
  eq(field: string, value: unknown): SortRange;
  gt(field: string, value: unknown): SortRange;
  gte(field: string, value: unknown): SortRange;
  lt(field: string, value: unknown): SortRange;
};

/** One platform's rows of one stage in `field` order, narrowed by `narrow`. */
function sortedRows(
  ctx: QueryCtx,
  platform: Platform,
  stage: Stage,
  field: SortField,
  order: "asc" | "desc",
  narrow: (q: SortRange) => SortRange,
) {
  return ctx.db
    .query("contentItems")
    .withIndex(INDEX_BY_FIELD[field] as "by_platform_stage_createdAt", (q) => {
      const base = (q as unknown as SortRange).eq("platform", platform).eq("stage", stage);
      return narrow(base) as unknown as IndexRange;
    })
    .order(order);
}

/**
 * Up to `limit` rows of one platform and stage that come after `after` in
 * (`field`, creation time) order: first the rest of the rows sharing its
 * value, then the rows past it. Two exact index ranges, so nothing is skipped.
 */
async function rowsAfter(
  ctx: QueryCtx,
  platform: Platform,
  stage: Stage,
  lane: Lane,
  after: Position | null,
  limit: number,
): Promise<Item[]> {
  const { field, order } = lane;
  if (!after) return sortedRows(ctx, platform, stage, field, order, (q) => q).take(limit);
  const step = order === "asc" ? "gt" : "lt";
  const value = after.value ?? undefined;
  const same = await sortedRows(ctx, platform, stage, field, order, (q) =>
    q.eq(field, value)[step]("_creationTime", after.ct),
  ).take(limit);
  if (same.length >= limit) return same;
  // A missing value sorts first: in descending order nothing comes after it,
  // in ascending order every row with a value does.
  if (value === undefined && order === "desc") return same;
  const rest = await sortedRows(ctx, platform, stage, field, order, (q) =>
    value === undefined ? q.gte(field, Number.NEGATIVE_INFINITY) : q[step](field, value),
  ).take(limit - same.length);
  return [...same, ...rest];
}

/**
 * One page of a lane-ordered view (see takePage). Reads lane by lane from the
 * start cursor, at most numItems + 1 rows per stage and platform (a pinned
 * page: up to its end cursor, at most PINNED_PAGE_MAX + 1).
 */
async function readPage(
  ctx: QueryCtx,
  lanes: readonly Lane[],
  platform: Platform | undefined,
  opts: { numItems: number; cursor: string | null; endCursor?: string | null },
): Promise<PaginationResult<Item>> {
  const numItems = Math.min(PINNED_PAGE_MAX, Math.max(1, Math.floor(opts.numItems) || 1));
  const start = decodeCursor(opts.cursor, lanes.length);
  const end = decodeCursor(opts.endCursor, lanes.length);
  const want = end ? PINNED_PAGE_MAX : numItems;
  const read: LaneRow<Item>[] = [];
  for (let i = start?.lane ?? 0; i < lanes.length; i++) {
    if (end && i > end.lane) break;
    const lane = lanes[i];
    const after = start && start.lane === i ? start : null;
    const limit = want + 1 - read.length;
    const lists = await Promise.all(
      lane.stages.flatMap((stage) => platformsFor(platform).map((p) => rowsAfter(ctx, p, stage, lane, after, limit))),
    );
    read.push(...mergeByField(lists, lane.field, lane.order, limit).map((row) => ({ row, lane: i })));
    if (read.length > want) break;
  }
  return takePage(read, lanes, numItems, { cursor: opts.cursor, end });
}

/** Title then caption hits for one stage, read from the search indexes. */
function searchStage(ctx: QueryCtx, stage: Stage, platform: Platform | undefined, text: string, limit: number) {
  const byField = (field: "title" | "caption") =>
    ctx.db
      .query("contentItems")
      .withSearchIndex(field === "title" ? "search_title" : "search_caption", (q) => {
        const base = q.search(field, text).eq("stage", stage);
        return platform ? base.eq("platform", platform) : base;
      })
      .take(limit);
  return Promise.all([byField("title"), byField("caption")]);
}

/** How many items a column holds, stopping once the count passes `cap`. */
async function countColumn(
  ctx: QueryCtx,
  column: BoardColumn,
  platform: Platform | undefined,
  text: string,
  cap: number,
) {
  let seen = 0;
  for (const seg of columnSegments(column)) {
    if (text) {
      const hits = await searchStage(ctx, seg.stage, platform, text, cap + 1 - seen);
      seen += mergeSearchHits(hits, cap + 1, text).items.length;
    } else {
      for (const p of platformsFor(platform)) {
        seen += (await stageRows(ctx, p, seg.stage, seg.field, seg.order).take(cap + 1 - seen)).length;
        if (seen > cap) break;
      }
    }
    if (seen > cap) break;
  }
  return cappedCount(seen, cap);
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

/**
 * One page of a Pipeline column in column order (see columnSegments). Cursor
 * pages, so "Load more" reaches every card however long the column is; the
 * client pins each loaded page to its end cursor (hooks/use-cursor-pages.ts).
 */
export const column = query({
  args: {
    column: COLUMN,
    platform: v.optional(PLATFORM),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args): Promise<PaginationResult<Item>> => {
    await requireRole(ctx, "viewer");
    return readPage(ctx, columnLanes(args.column), args.platform, args.paginationOpts);
  },
});

/**
 * A Pipeline column's search: the best `limit` matches (title hits first) that
 * contain every word of `search`. Relevance order cannot be cursor-paged, so
 * "Load more" asks again with a larger limit, up to COLUMN_SEARCH_MAX.
 */
export const columnSearch = query({
  args: {
    column: COLUMN,
    platform: v.optional(PLATFORM),
    search: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ items: Item[]; hasMore: boolean }> => {
    await requireRole(ctx, "viewer");
    const limit = columnLimit(args.limit);
    const text = searchText(args.search);
    if (!text) return { items: [], hasMore: false };
    const lists: Item[][] = [];
    for (const seg of columnSegments(args.column)) {
      lists.push(...(await searchStage(ctx, seg.stage, args.platform, text, limit + 1)));
    }
    return mergeSearchHits(lists, limit, text);
  },
});

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

/** One page of Studio's drafts (every stage but published), newest first. */
export const drafts = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args): Promise<PaginationResult<Item>> => {
    await requireRole(ctx, "viewer");
    return readPage(ctx, DRAFT_LANES, undefined, args.paginationOpts);
  },
});

/** One content item, or null when it is gone (Studio keeps the open item after it publishes). */
export const item = query({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "viewer");
    return await ctx.db.get(id);
  },
});

/** Every column's size for the same filters, exact up to COLUMN_COUNT_CAP. */
export const columnCounts = query({
  args: { platform: v.optional(PLATFORM), search: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const text = searchText(args.search);
    const entries = await Promise.all(
      BOARD_COLUMNS.map(
        async (c) => [c, await countColumn(ctx, c, args.platform, text, COLUMN_COUNT_CAP)] as const,
      ),
    );
    return Object.fromEntries(entries) as Record<BoardColumn, { count: number; capped: boolean }>;
  },
});

/** Sidebar badges: items in Production and in the Scheduled column ("99+" past the cap). */
export const navCounts = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    const [production, scheduled] = await Promise.all([
      countColumn(ctx, "production", undefined, "", COUNT_BADGE_CAP),
      countColumn(ctx, "scheduled", undefined, "", COUNT_BADGE_CAP),
    ]);
    return { production, scheduled };
  },
});

// ---------------------------------------------------------------------------
// Pulse
// ---------------------------------------------------------------------------

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const UP_NEXT = 4;

/**
 * Pulse tiles: drafts (Ideation + Production), items due in the next 7 days
 * and the next few in the queue. `now` comes from the client (rounded to the
 * minute) so the result stays cacheable.
 */
export const pulse = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    await requireRole(ctx, "viewer");
    const ideation = await countColumn(ctx, "ideation", undefined, "", COLUMN_COUNT_CAP);
    const production = await countColumn(ctx, "production", undefined, "", COLUMN_COUNT_CAP);
    const drafts = cappedCount(ideation.count + production.count, COLUMN_COUNT_CAP);

    let due = 0;
    for (const stage of ["scheduled", "publishing"] as const) {
      if (due > COLUMN_COUNT_CAP) break;
      const rows = await ctx.db
        .query("contentItems")
        .withIndex("by_stage_scheduledAt", (q) =>
          q.eq("stage", stage).gte("scheduledAt", now).lte("scheduledAt", now + WEEK_MS),
        )
        .take(COLUMN_COUNT_CAP + 1 - due);
      due += rows.length;
    }

    const upNext = await ctx.db
      .query("contentItems")
      .withIndex("by_stage_scheduledAt", (q) => q.eq("stage", "scheduled"))
      .order("asc")
      .take(UP_NEXT);

    return {
      drafts: { ...drafts, capped: drafts.capped || ideation.capped || production.capped },
      scheduledThisWeek: cappedCount(due, COLUMN_COUNT_CAP),
      upNext,
    };
  },
});

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

const RANGE_ARGS = {
  start: v.number(),
  end: v.number(),
  platform: v.optional(PLATFORM),
  status: v.optional(CALENDAR_STATUS),
};

/**
 * Items whose Calendar time falls in [start, end), earliest first. Reads at
 * most cap + 1 rows; `capped` when there were more.
 */
async function readRange(
  ctx: QueryCtx,
  args: { start: number; end: number; platform?: Platform; status?: CalendarStatus },
  cap: number,
): Promise<{ rows: Item[]; capped: boolean }> {
  if (!isValidRange(args.start, args.end)) throw new ConvexError("Pick a shorter date range.");
  const range = { start: args.start, end: args.end };
  const rows: Item[] = [];
  for (const stage of calendarStages(args.status)) {
    for (const p of platformsFor(args.platform)) {
      if (rows.length > cap) break;
      rows.push(...(await stageRows(ctx, p, stage, calendarField(stage), "asc", range).take(cap + 1 - rows.length)));
    }
  }
  const sorted = sortByEventTs(rows);
  return { rows: sorted.slice(0, cap), capped: sorted.length > cap };
}

/** The month grid: a slim event per item in the visible range (the grid's first to last day). */
export const calendarRange = query({
  args: RANGE_ARGS,
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const { rows, capped } = await readRange(ctx, args, MONTH_EVENT_CAP);
    const events = rows.map((r) => ({
      _id: r._id,
      title: r.title,
      stage: r.stage,
      platform: r.platform,
      format: r.format,
      ts: eventTs(r) ?? 0,
    }));
    return { events, capped };
  },
});

/** The day panel: every item on one day (up to DAY_ITEM_CAP), earliest first. */
export const calendarDay = query({
  args: RANGE_ARGS,
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const { rows, capped } = await readRange(ctx, args, DAY_ITEM_CAP);
    return { items: rows, capped };
  },
});

/** The first `limit` items of the range by Calendar time, read from every stage and platform. */
async function readEarliest(
  ctx: QueryCtx,
  args: { start: number; end: number; platform?: Platform; status?: CalendarStatus },
  limit: number,
): Promise<Item[]> {
  const range = { start: args.start, end: args.end };
  const lists = await Promise.all(
    calendarStages(args.status).flatMap((stage) =>
      platformsFor(args.platform).map((p) => stageRows(ctx, p, stage, calendarField(stage), "asc", range).take(limit)),
    ),
  );
  return sortByEventTs(lists.flat()).slice(0, limit);
}

/**
 * The Agenda: one numbered page of the range's items, earliest first. The
 * total is exact up to AGENDA_CAP ("200+" past it), so a page change reads at
 * most AGENDA_CAP + 1 rows; past the cap the page's rows are read again from
 * every stage so they stay in time order.
 */
export const agenda = query({
  args: { ...RANGE_ARGS, page: v.optional(v.number()), pageSize: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    const { rows, capped } = await readRange(ctx, args, AGENDA_CAP);
    const page = slicePage(rows, win, { cap: AGENDA_CAP, scanCapped: capped });
    if (!capped) return page;
    const end = Math.min(win.end, AGENDA_CAP);
    const earliest = await readEarliest(ctx, args, end);
    return { ...page, items: earliest.slice(win.start, end) };
  },
});
