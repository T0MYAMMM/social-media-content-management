import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { consumeRateLimit } from "./lib/rateLimit";
import { bumpUsage } from "./lib/aiUsage";
import { PAGE_SCAN_CAP, pageWindow, slicePage } from "./lib/paging";

/** One page of chat history, newest chat first, with numbered-page totals. */
export const sessionsPage = query({
  args: { page: v.optional(v.number()), pageSize: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    const matches = await ctx.db
      .query("copilotSessions")
      .withIndex("by_startedAt")
      .order("desc")
      .take(PAGE_SCAN_CAP + 1);
    return slicePage(matches, win);
  },
});

/**
 * @deprecated The newest 100, for clients built before chat history had
 * pages. The app reads `sessionsPage`.
 */
export const listSessions = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("copilotSessions")
      .withIndex("by_startedAt")
      .order("desc")
      .take(100);
  },
});

export const messages = query({
  args: { sessionId: v.id("copilotSessions") },
  handler: async (ctx, { sessionId }) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("copilotMessages")
      .withIndex("by_session_ts", (q) => q.eq("sessionId", sessionId))
      .order("asc")
      .take(500);
  },
});

export const startSession = mutation({
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    await requireRole(ctx, "editor");
    return await ctx.db.insert("copilotSessions", {
      title,
      startedAt: Date.now(),
    });
  },
});

export const addMessage = mutation({
  args: {
    sessionId: v.id("copilotSessions"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(v.array(v.string())),
  },
  handler: async (ctx, data) => {
    await requireRole(ctx, "editor");
    return await ctx.db.insert("copilotMessages", { ...data, ts: Date.now() });
  },
});

export const removeSession = mutation({
  args: { id: v.id("copilotSessions") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "editor");
    const msgs = await ctx.db
      .query("copilotMessages")
      .withIndex("by_session_ts", (q) => q.eq("sessionId", id))
      .collect();
    for (const m of msgs) await ctx.db.delete(m._id);
    await ctx.db.delete(id);
  },
});

/** Server-only: take one rate-limit slot for a user (called by the AI actions). */
export const takeRateLimit = internalMutation({
  args: {
    userId: v.id("users"),
    bucket: v.union(v.literal("chat"), v.literal("generate"), v.literal("reindex")),
  },
  handler: async (ctx, { userId, bucket }) => consumeRateLimit(ctx, userId, bucket),
});

/** Server-only: add the tokens a model call reported to today's usage row. */
export const recordTokens = internalMutation({
  args: {
    userId: v.id("users"),
    bucket: v.union(v.literal("chat"), v.literal("generate")),
    inputTokens: v.number(),
    outputTokens: v.number(),
  },
  handler: async (ctx, { userId, bucket, inputTokens, outputTokens }) => {
    const clean = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
    await bumpUsage(ctx, userId, bucket, { inputTokens: clean(inputTokens), outputTokens: clean(outputTokens) });
  },
});
