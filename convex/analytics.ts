import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";

export const snapshots = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("analyticsSnapshots")
      .order("asc")
      .take(2000);
  },
});

export const metrics = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("postMetrics")
      .withIndex("by_ts")
      .order("desc")
      .take(500);
  },
});

/**
 * Persist one sync run. Idempotent: the snapshot is keyed by (account, UTC day)
 * and each post by (platform, externalId), so re-syncing the same day/post
 * updates the existing rows instead of adding new ones. Posts that Cadence
 * published are linked back to their content item via `externalId`.
 */
export const saveSync = internalMutation({
  args: {
    accountId: v.id("socialAccounts"),
    platform: PLATFORM,
    snapshot: v.object({
      date: v.number(),
      followers: v.number(),
      reach: v.number(),
      impressions: v.number(),
      engagement: v.number(),
      profileViews: v.number(),
    }),
    posts: v.array(
      v.object({
        externalId: v.string(),
        caption: v.string(),
        thumbUrl: v.string(),
        likes: v.number(),
        comments: v.number(),
        shares: v.number(),
        saves: v.number(),
        reach: v.number(),
        ts: v.number(),
      }),
    ),
  },
  handler: async (ctx, { accountId, platform, snapshot, posts }) => {
    const existingSnap = await ctx.db
      .query("analyticsSnapshots")
      .withIndex("by_account_date", (q) => q.eq("accountId", accountId).eq("date", snapshot.date))
      .first();
    if (existingSnap) await ctx.db.patch(existingSnap._id, snapshot);
    else await ctx.db.insert("analyticsSnapshots", { accountId, ...snapshot });

    for (const post of posts) {
      const existing = await ctx.db
        .query("postMetrics")
        .withIndex("by_platform_external", (q) => q.eq("platform", platform).eq("externalId", post.externalId))
        .first();
      if (existing) {
        // Keep a thumbnail we already have if the API did not return one this time.
        await ctx.db.patch(existing._id, { ...post, thumbUrl: post.thumbUrl || existing.thumbUrl });
        continue;
      }
      const item = await ctx.db
        .query("contentItems")
        .withIndex("by_externalId", (q) => q.eq("externalId", post.externalId))
        .first();
      await ctx.db.insert("postMetrics", {
        platform,
        ...post,
        ...(item ? { contentItemId: item._id } : {}),
      });
    }
    return { snapshots: 1, posts: posts.length };
  },
});
