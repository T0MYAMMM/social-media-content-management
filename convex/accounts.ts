import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { PLATFORM } from "./schema";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { pickPublishAccount } from "./lib/publishAccount";
import { redactAccount, type AccountRow } from "./lib/accountTokens";

// Public shape is REDACTED: the access token never leaves the backend. Clients
// get `hasToken` / `tokenExpiresAt` / `platformUserId` instead.
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    const rows = await ctx.db.query("socialAccounts").order("desc").take(100);
    return rows.map((r) => redactAccount(r as AccountRow));
  },
});

/**
 * How many content items are queued to publish on a platform. Shown in the
 * disconnect confirmation. Capped (the UI renders "N+") so it stays cheap.
 */
export const scheduledCount = query({
  args: { platform: PLATFORM },
  handler: async (ctx, { platform }) => {
    await requireRole(ctx, "viewer");
    const CAP = 200;
    const rows = await ctx.db
      .query("contentItems")
      .withIndex("by_platform_stage_scheduledAt", (q) => q.eq("platform", platform).eq("stage", "scheduled"))
      .take(CAP + 1);
    return { count: Math.min(rows.length, CAP), capped: rows.length > CAP };
  },
});

// ---- Internal (never callable from clients; these DO see the token) ----

/** The account the next post on a platform goes out from, or null. */
export const getForPublish = internalQuery({
  args: { platform: PLATFORM },
  handler: async (ctx, { platform }) => {
    const rows = await ctx.db
      .query("socialAccounts")
      .withIndex("by_platform", (q) => q.eq("platform", platform))
      .collect();
    return pickPublishAccount(rows, (a) => !!a.accessToken);
  },
});

/** Full account row including the token. Internal use only. */
export const getInternal = internalQuery({
  args: { id: v.id("socialAccounts") },
  handler: async (ctx, { id }) => await ctx.db.get(id),
});

/** Persist the OAuth result on the account record. */
export const saveConnection = internalMutation({
  args: {
    id: v.id("socialAccounts"),
    accessToken: v.string(),
    tokenExpiresAt: v.optional(v.number()),
    platformUserId: v.string(),
    handle: v.optional(v.string()),
  },
  handler: async (ctx, { id, handle, ...conn }) => {
    await ctx.db.patch(id, {
      ...conn,
      connected: true,
      ...(handle ? { handle } : {}),
    });
  },
});

/**
 * Swap a legacy plaintext token for its encrypted form. Compare-and-set: only
 * applies if the stored value is still `from`, so a concurrent reconnect wins.
 */
export const setSealedToken = internalMutation({
  args: { id: v.id("socialAccounts"), from: v.string(), to: v.string() },
  handler: async (ctx, { id, from, to }) => {
    const row = await ctx.db.get(id);
    if (row && row.accessToken === from) await ctx.db.patch(id, { accessToken: to });
  },
});

/** Fold sync results into the cached profile fields without touching identity or secrets. */
export const patchStats = internalMutation({
  args: {
    id: v.id("socialAccounts"),
    followers: v.number(),
    following: v.optional(v.number()),
    avatarUrl: v.optional(v.string()),
    handle: v.optional(v.string()),
    lastSyncedAt: v.number(),
  },
  handler: async (ctx, { id, following, avatarUrl, handle, ...rest }) => {
    await ctx.db.patch(id, {
      ...rest,
      ...(following !== undefined ? { following } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      ...(handle ? { handle } : {}),
    });
  },
});

export const upsert = mutation({
  args: {
    id: v.optional(v.id("socialAccounts")),
    platform: PLATFORM,
    handle: v.string(),
    displayName: v.string(),
    avatarUrl: v.string(),
    followers: v.number(),
    following: v.number(),
    // Accepted for older clients but ignored: an account is connected only by
    // the OAuth flow and disconnected only by setConnected (which forgets the token).
    connected: v.optional(v.boolean()),
    lastSyncedAt: v.optional(v.number()),
  },
  handler: async (ctx, { id, connected, ...data }) => {
    const me = await requireRole(ctx, "admin");
    void connected;
    if (id) {
      await ctx.db.patch(id, data);
      return id;
    }
    const newId = await ctx.db.insert("socialAccounts", { ...data, connected: false });
    await writeAudit(ctx, me, {
      action: "social.add",
      targetType: "socialAccount",
      targetId: newId,
      targetLabel: `${data.platform} @${data.handle}`,
    });
    return newId;
  },
});

export const remove = mutation({
  args: { id: v.id("socialAccounts") },
  handler: async (ctx, { id }) => {
    const me = await requireRole(ctx, "admin");
    const row = await ctx.db.get(id);
    await ctx.db.delete(id);
    if (row) {
      await writeAudit(ctx, me, {
        action: "social.remove",
        targetType: "socialAccount",
        targetId: id,
        targetLabel: `${row.platform} @${row.handle}`,
      });
    }
  },
});

export const setConnected = mutation({
  args: { id: v.id("socialAccounts"), connected: v.boolean() },
  handler: async (ctx, { id, connected }) => {
    const me = await requireRole(ctx, "admin");
    // Disconnecting forgets the credentials. Connecting is only possible via
    // the OAuth flow (which stores the token), never by flipping the flag.
    if (connected) throw new ConvexError("Use Connect to link an account via OAuth.");
    await ctx.db.patch(id, {
      connected: false,
      accessToken: undefined,
      tokenExpiresAt: undefined,
      platformUserId: undefined,
    });
    const row = await ctx.db.get(id);
    await writeAudit(ctx, me, {
      action: "social.disconnect",
      targetType: "socialAccount",
      targetId: id,
      targetLabel: row ? `${row.platform} @${row.handle}` : undefined,
    });
  },
});
