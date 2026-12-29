import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";
import { storedContentType } from "./lib/storedFile";
import {
  PAGE_SCAN_CAP,
  cappedCount,
  collectMatches,
  matchesText,
  pageWindow,
  searchText,
  slicePage,
} from "./lib/paging";

const SOURCE = v.union(
  v.literal("upload"),
  v.literal("google-photos"),
  v.literal("gdrive"),
  v.literal("url"),
  v.literal("unsplash"),
);

const FIELDS = {
  source: SOURCE,
  url: v.string(),
  storageId: v.optional(v.id("_storage")),
  thumbUrl: v.string(),
  width: v.number(),
  height: v.number(),
  alt: v.string(),
  tags: v.array(v.string()),
};

/** Most ids `byIds` resolves in one call. */
const MAX_IDS = 200;

/**
 * One Gallery page, newest first, with numbered-page totals (lib/paging.ts).
 * The source filter is an index range. The search (alt text and tags) cannot
 * use an index, so it looks through the newest PAGE_SCAN_LIMIT assets of that
 * source; `capped` says older ones were not searched.
 */
export const page = query({
  args: {
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
    source: v.optional(SOURCE),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, "viewer");
    const win = pageWindow(args.page, args.pageSize);
    const source = args.source;
    const rows = (
      source
        ? ctx.db.query("mediaAssets").withIndex("by_source_createdAt", (q) => q.eq("source", source))
        : ctx.db.query("mediaAssets").withIndex("by_createdAt")
    ).order("desc");
    const text = searchText(args.search);
    if (!text) return slicePage(await rows.take(PAGE_SCAN_CAP + 1), win);
    const { matches, scanCapped } = await collectMatches(rows, (m: Doc<"mediaAssets">) =>
      matchesText([m.alt, ...m.tags], text),
    );
    return slicePage(matches, win, { scanCapped });
  },
});

/** How many assets the Gallery holds (capped at PAGE_SCAN_CAP). */
export const total = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    const rows = await ctx.db.query("mediaAssets").withIndex("by_createdAt").take(PAGE_SCAN_CAP + 1);
    return cappedCount(rows.length);
  },
});

/**
 * The assets with these ids (unknown or deleted ids are left out), for
 * thumbnails and the Studio preview. `contentType` is null for linked images.
 */
export const byIds = query({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, { ids }) => {
    await requireRole(ctx, "viewer");
    const out: (Doc<"mediaAssets"> & { contentType: string | null })[] = [];
    for (const raw of [...new Set(ids)].slice(0, MAX_IDS)) {
      const id = ctx.db.normalizeId("mediaAssets", raw);
      const asset = id ? await ctx.db.get(id) : null;
      if (asset) out.push({ ...asset, contentType: await storedContentType(ctx, asset.storageId) });
    }
    return out;
  },
});

/**
 * @deprecated The newest 300, for clients built before the Gallery had pages.
 * The app reads `page`, `total` and `byIds`.
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db
      .query("mediaAssets")
      .withIndex("by_createdAt")
      .order("desc")
      .take(300);
  },
});

export const create = mutation({
  args: FIELDS,
  handler: async (ctx, data) => {
    await requireRole(ctx, "editor");
    return await ctx.db.insert("mediaAssets", { ...data, createdAt: Date.now() });
  },
});

export const upsert = mutation({
  args: { id: v.optional(v.id("mediaAssets")), ...FIELDS },
  handler: async (ctx, { id, ...data }) => {
    await requireRole(ctx, "editor");
    if (id) {
      await ctx.db.patch(id, data);
      return id;
    }
    return await ctx.db.insert("mediaAssets", { ...data, createdAt: Date.now() });
  },
});

/** Delete an asset, and its stored file when it has one. */
export const remove = mutation({
  args: { id: v.id("mediaAssets") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "editor");
    const asset = await ctx.db.get(id);
    if (!asset) return;
    await ctx.db.delete(id);
    if (asset.storageId) await ctx.storage.delete(asset.storageId);
  },
});
