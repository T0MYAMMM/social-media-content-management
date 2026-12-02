import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";
import { COUNT_BADGE_CAP, PAGE_SCAN_CAP, cappedCount, pageWindow, slicePage } from "./lib/paging";
import { emitWebhook } from "./lib/webhookEmit";
import { inboxEventData } from "./lib/webhooks";

const TYPE = v.union(
  v.literal("comment"),
  v.literal("mention"),
  v.literal("reply"),
  v.literal("dm"),
);
const SENTIMENT = v.union(v.literal("pos"), v.literal("neu"), v.literal("neg"));
const STATUS = v.union(
  v.literal("unread"),
  v.literal("replied"),
  v.literal("archived"),
);

/** Inbox segments: everything, unread only, or one interaction type. */
const SEGMENT = v.union(
  v.literal("all"),
  v.literal("unread"),
  v.literal("comment"),
  v.literal("mention"),
  v.literal("reply"),
  v.literal("dm"),
);
type Segment = "all" | "unread" | Doc<"interactions">["type"];
type Platform = Doc<"interactions">["platform"];
const SEGMENTS: Segment[] = ["all", "unread", "comment", "mention", "reply", "dm"];

/** The segment (and platform) as one index range, newest first. */
function segmentQuery(ctx: QueryCtx, segment: Segment, platform: Platform | undefined) {
  const table = ctx.db.query("interactions");
  if (segment === "all") {
    return platform
      ? table.withIndex("by_platform_ts", (q) => q.eq("platform", platform))
      : table.withIndex("by_ts");
  }
  if (segment === "unread") {
    return platform
      ? table.withIndex("by_platform_status_ts", (q) => q.eq("platform", platform).eq("status", "unread"))
      : table.withIndex("by_status_ts", (q) => q.eq("status", "unread"));
  }
  return platform
    ? table.withIndex("by_platform_type_ts", (q) => q.eq("platform", platform).eq("type", segment))
    : table.withIndex("by_type_ts", (q) => q.eq("type", segment));
}

/**
 * One Inbox page, newest first, with numbered-page totals (lib/paging.ts).
 * Totals are exact up to PAGE_SCAN_CAP; past it `capped` is true.
 */
export const page = query({
  args: {
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
    segment: v.optional(SEGMENT),
    platform: v.optional(PLATFORM),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    const matches = await segmentQuery(ctx, args.segment ?? "all", args.platform)
      .order("desc")
      .take(PAGE_SCAN_CAP + 1);
    return slicePage(matches, win);
  },
});

/** How many interactions each segment chip holds for a platform (capped at COUNT_BADGE_CAP, shown "99+"). */
export const counts = query({
  args: { platform: v.optional(PLATFORM) },
  handler: async (ctx, { platform }) => {
    await requireRole(ctx, "viewer");
    const entries = await Promise.all(
      SEGMENTS.map(async (segment) => {
        const rows = await segmentQuery(ctx, segment, platform).take(COUNT_BADGE_CAP + 1);
        return [segment, cappedCount(rows.length, COUNT_BADGE_CAP)] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<Segment, { count: number; capped: boolean }>;
  },
});

/** Unread count (capped at COUNT_BADGE_CAP, shown "99+") and the newest few unread, for the sidebar badge and Pulse. */
export const unreadSummary = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    const rows = await segmentQuery(ctx, "unread", undefined).order("desc").take(COUNT_BADGE_CAP + 1);
    return { ...cappedCount(rows.length, COUNT_BADGE_CAP), recent: rows.slice(0, 3) };
  },
});

/**
 * @deprecated The newest 300, for clients built before the Inbox had pages.
 * The app reads `page`, `counts` and `unreadSummary`.
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db.query("interactions").withIndex("by_ts").order("desc").take(300);
  },
});

export const upsert = mutation({
  args: {
    id: v.optional(v.id("interactions")),
    accountId: v.optional(v.id("socialAccounts")),
    platform: PLATFORM,
    type: TYPE,
    author: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    sentiment: v.optional(SENTIMENT),
    status: STATUS,
    externalId: v.optional(v.string()),
    ts: v.number(),
  },
  handler: async (ctx, { id, ...data }) => {
    const me = await requireRole(ctx, "editor");
    if (id) {
      await ctx.db.patch(id, data);
      return id;
    }
    const newId = await ctx.db.insert("interactions", data);
    await emitWebhook(ctx, "inbox.received", inboxEventData({ ...data, _id: newId }), me.userId);
    return newId;
  },
});

export const setStatus = mutation({
  args: { id: v.id("interactions"), status: STATUS },
  handler: async (ctx, { id, status }) => {
    await requireRole(ctx, "editor");
    await ctx.db.patch(id, { status });
  },
});

export const remove = mutation({
  args: { id: v.id("interactions") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "editor");
    await ctx.db.delete(id);
  },
});
