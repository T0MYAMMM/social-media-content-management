import { ConvexError, v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";
import { COUNT_BADGE_CAP, PAGE_SCAN_CAP, cappedCount, pageWindow, searchText, slicePage } from "./lib/paging";
import {
  BOARD_COLUMNS,
  COLUMN_COUNT_CAP,
  DAY_ITEM_CAP,
  MONTH_EVENT_CAP,
  PLATFORMS,
  calendarField,
  calendarStages,
  columnLimit,
  columnSegments,
  eventTs,
  isValidRange,
  mergeByField,
  mergeSearchHits,
  sortByEventTs,
  type BoardColumn,
  type CalendarStatus,
  type Platform,
  type Segment,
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

/** The first `limit` rows of a segment across the platforms, in the segment's order. */
async function readSegment(ctx: QueryCtx, seg: Segment, platforms: readonly Platform[], limit: number) {
  const lists = await Promise.all(
    platforms.map((p) => stageRows(ctx, p, seg.stage, seg.field, seg.order).take(limit)),
  );
  return mergeByField(lists, seg.field, seg.order, limit);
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
      seen += mergeSearchHits(hits, cap + 1).items.length;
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
 * One Pipeline column: its first `limit` cards in column order (see
 * columnSegments), or the best search matches when `search` is set.
 * "Load more" asks again with a larger limit, so the column stays live.
 */
export const column = query({
  args: {
    column: COLUMN,
    platform: v.optional(PLATFORM),
    search: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ items: Item[]; hasMore: boolean }> => {
    await requireRole(ctx, "viewer");
    const limit = columnLimit(args.limit);
    const text = searchText(args.search);
    const segments = columnSegments(args.column);

    if (text) {
      const lists: Item[][] = [];
      for (const seg of segments) lists.push(...(await searchStage(ctx, seg.stage, args.platform, text, limit + 1)));
      return mergeSearchHits(lists, limit);
    }

    const items: Item[] = [];
    for (const seg of segments) {
      const want = limit + 1 - items.length;
      if (want <= 0) break;
      items.push(...(await readSegment(ctx, seg, platformsFor(args.platform), want)));
    }
    return { items: items.slice(0, limit), hasMore: items.length > limit };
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

/** The Agenda: one numbered page of the range's items, earliest first. */
export const agenda = query({
  args: { ...RANGE_ARGS, page: v.optional(v.number()), pageSize: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    // cap + 1 rows tell slicePage whether the total passed the cap.
    const { rows, capped } = await readRange(ctx, args, PAGE_SCAN_CAP + 1);
    return slicePage(rows, win, { scanCapped: capped });
  },
});
