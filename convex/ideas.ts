import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";
import { PAGE_SCAN_CAP, cappedCount, pageWindow, slicePage } from "./lib/paging";

const STATUS = v.union(
  v.literal("spark"),
  v.literal("exploring"),
  v.literal("approved"),
  v.literal("archived"),
);

type IdeaStatus = Doc<"contentIdeas">["status"];
const STATUSES: IdeaStatus[] = ["spark", "exploring", "approved", "archived"];
/** Most cards a board column shows before "Show all". */
const BOARD_LIMIT_MAX = 50;

/** One column's ideas, best score first (ties: newest first). */
function column(ctx: QueryCtx, status: IdeaStatus) {
  return ctx.db
    .query("contentIdeas")
    .withIndex("by_status_score", (q) => q.eq("status", status))
    .order("desc");
}

/**
 * The Ideation board: the first `limit` ideas of each column and the column's
 * size (capped at PAGE_SCAN_CAP). "Show all" opens the column as a paged list.
 */
export const board = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const limit = Math.min(BOARD_LIMIT_MAX, Math.max(1, Math.floor(args.limit ?? 20)));
    const entries = await Promise.all(
      STATUSES.map(async (status) => {
        const rows = await column(ctx, status).take(PAGE_SCAN_CAP + 1);
        return [status, { items: rows.slice(0, limit), ...cappedCount(rows.length) }] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<
      IdeaStatus,
      { items: Doc<"contentIdeas">[]; count: number; capped: boolean }
    >;
  },
});

/** One page of one column, best score first, with numbered-page totals. */
export const page = query({
  args: { status: STATUS, page: v.optional(v.number()), pageSize: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    return slicePage(await column(ctx, args.status).take(PAGE_SCAN_CAP + 1), win);
  },
});

/** How many ideas each column holds (capped), for the sidebar badge and Pulse. */
export const counts = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    const entries = await Promise.all(
      STATUSES.map(async (status) => {
        const rows = await ctx.db
          .query("contentIdeas")
          .withIndex("by_status_createdAt", (q) => q.eq("status", status))
          .take(PAGE_SCAN_CAP + 1);
        return [status, cappedCount(rows.length)] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<IdeaStatus, { count: number; capped: boolean }>;
  },
});

/**
 * @deprecated The newest 300, for clients built before Ideation had pages.
 * The app reads `board`, `page` and `counts`.
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("contentIdeas")
      .withIndex("by_createdAt")
      .order("desc")
      .take(300);
  },
});

export const upsert = mutation({
  args: {
    id: v.optional(v.id("contentIdeas")),
    title: v.string(),
    hook: v.string(),
    notes: v.string(),
    status: STATUS,
    source: v.union(v.literal("ai"), v.literal("manual")),
    platform: v.optional(PLATFORM),
    tags: v.array(v.string()),
    score: v.number(),
  },
  handler: async (ctx, { id, ...data }) => {
    await requireRole(ctx, "editor");
    if (id) {
      await ctx.db.patch(id, data);
      return id;
    }
    return await ctx.db.insert("contentIdeas", { ...data, createdAt: Date.now() });
  },
});

export const remove = mutation({
  args: { id: v.id("contentIdeas") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "editor");
    await ctx.db.delete(id);
  },
});

export const setStatus = mutation({
  args: { id: v.id("contentIdeas"), status: STATUS },
  handler: async (ctx, { id, status }) => {
    await requireRole(ctx, "editor");
    await ctx.db.patch(id, { status });
  },
});
