import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";

export const get = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db.query("aiConfig").first();
  },
});

const FIELDS = {
  model: v.optional(v.string()),
  systemOverlay: v.optional(v.string()),
  temperature: v.optional(v.number()),
  retrievalEnabled: v.optional(v.boolean()),
};

export const upsert = mutation({
  args: FIELDS,
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");

    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(args)) {
      if (val !== undefined) patch[k] = val;
    }

    const existing = await ctx.db.query("aiConfig").first();
    if (existing) {
      await ctx.db.patch(existing._id, patch);
      return existing._id;
    }
    return ctx.db.insert("aiConfig", patch);
  },
});
