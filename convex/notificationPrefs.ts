import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { pickPrefs, resolvePrefs, type NotificationPrefs } from "./lib/notifications";

// The signed-in member's in-app alert preferences (lib/notifications.ts).
// Each member manages their own (viewer+).

/** Your preferences, defaults filled in. */
export const get = query({
  args: {},
  handler: async (ctx): Promise<NotificationPrefs> => {
    const me = await requireRole(ctx, "viewer");
    const row = await ctx.db
      .query("notificationPrefs")
      .withIndex("by_user", (q) => q.eq("userId", me.userId))
      .first();
    return resolvePrefs(row);
  },
});

/** Change some of your preferences; returns the full set. */
export const update = mutation({
  args: {
    publishFailed: v.optional(v.boolean()),
    publishSucceeded: v.optional(v.boolean()),
    inboxNew: v.optional(v.boolean()),
    tokenExpiring: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<NotificationPrefs> => {
    const me = await requireRole(ctx, "viewer");
    const patch = { ...pickPrefs(args), updatedAt: Date.now() };
    const row = await ctx.db
      .query("notificationPrefs")
      .withIndex("by_user", (q) => q.eq("userId", me.userId))
      .first();
    if (row) await ctx.db.patch(row._id, patch);
    else await ctx.db.insert("notificationPrefs", { userId: me.userId, ...patch });
    return resolvePrefs({ ...row, ...patch });
  },
});
