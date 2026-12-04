import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { revokeGoogleToken } from "./lib/googleOAuth";
import { decryptToken } from "./lib/tokenCrypto";

// Per-user Google Photos connection rows and the gallery writes of the
// Photos Picker import. Internal only: rows hold sealed tokens, so nothing
// here is callable from the client. The public surface is
// features/integrations/google_photos.ts.

/** The caller's connection row (sealed tokens), or null. */
export const getForUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("googleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
  },
});

/** Store a fresh connection (sealed tokens), replacing any earlier one for the user. */
export const save = internalMutation({
  args: {
    userId: v.id("users"),
    refreshToken: v.string(),
    accessToken: v.string(),
    accessTokenExpiresAt: v.optional(v.number()),
    scope: v.string(),
  },
  handler: async (ctx, { userId, ...tokens }) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("googleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(10);
    for (const row of rows) await ctx.db.delete(row._id);
    await ctx.db.insert("googleConnections", { userId, ...tokens, connectedAt: now, lastUsedAt: now });
    return now;
  },
});

/**
 * Store a refreshed access token (sealed), and a rotated refresh token when
 * Google sent one. Compare-and-set: the write is dropped (false) unless the row
 * still holds `expectedRefreshToken`, the sealed value the refresh used, so a
 * slower concurrent refresh never overwrites a newer rotation or a reconnect.
 */
export const setAccessToken = internalMutation({
  args: {
    userId: v.id("users"),
    expectedRefreshToken: v.string(),
    accessToken: v.string(),
    accessTokenExpiresAt: v.optional(v.number()),
    refreshToken: v.optional(v.string()),
  },
  handler: async (ctx, { userId, expectedRefreshToken, accessToken, accessTokenExpiresAt, refreshToken }) => {
    const row = await ctx.db
      .query("googleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!row || row.refreshToken !== expectedRefreshToken) return false;
    await ctx.db.patch(row._id, {
      accessToken,
      accessTokenExpiresAt,
      lastUsedAt: Date.now(),
      ...(refreshToken ? { refreshToken } : {}),
    });
    return true;
  },
});

/**
 * Delete the user's connection rows. With `expectedRefreshToken` only a row
 * still holding that sealed token goes, so a reconnect made meanwhile stays.
 */
export const remove = internalMutation({
  args: { userId: v.id("users"), expectedRefreshToken: v.optional(v.string()) },
  handler: async (ctx, { userId, expectedRefreshToken }) => {
    const rows = await ctx.db
      .query("googleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(10);
    const doomed = rows.filter((r) => expectedRefreshToken === undefined || r.refreshToken === expectedRefreshToken);
    for (const row of doomed) await ctx.db.delete(row._id);
    return doomed.length > 0;
  },
});

/**
 * Revoke a removed user's grant at Google (scheduled by members.remove after
 * the row is gone). Best effort: a failure is logged without the token.
 */
export const revokeSealed = internalAction({
  args: { sealedRefreshToken: v.string() },
  handler: async (_ctx, { sealedRefreshToken }) => {
    const key = process.env.TOKEN_ENCRYPTION_KEY;
    if (!key) return;
    try {
      await revokeGoogleToken(fetch, await decryptToken(sealedRefreshToken, key));
    } catch {
      console.warn("Could not revoke a removed member's Google Photos access.");
    }
  },
});

/** Which of these external ids already exist in the gallery (at most 100 looked up). */
export const existingExternalIds = internalQuery({
  args: { externalIds: v.array(v.string()) },
  handler: async (ctx, { externalIds }) => {
    const found: string[] = [];
    for (const externalId of [...new Set(externalIds)].slice(0, 100)) {
      const row = await ctx.db
        .query("mediaAssets")
        .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
        .first();
      if (row) found.push(externalId);
    }
    return found;
  },
});

/**
 * Add one imported Google Photos file to the gallery. Returns null (and drops
 * the stored file) when the same photo was imported meanwhile.
 */
export const insertImportedAsset = internalMutation({
  args: {
    storageId: v.id("_storage"),
    externalId: v.string(),
    width: v.number(),
    height: v.number(),
  },
  handler: async (ctx, { storageId, externalId, width, height }) => {
    const existing = await ctx.db
      .query("mediaAssets")
      .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
      .first();
    const url = existing ? null : await ctx.storage.getUrl(storageId);
    if (existing || !url) {
      await ctx.storage.delete(storageId);
      return null;
    }
    return await ctx.db.insert("mediaAssets", {
      source: "google-photos",
      url,
      storageId,
      thumbUrl: url,
      width,
      height,
      alt: "",
      tags: [],
      createdAt: Date.now(),
      externalId,
    });
  },
});
