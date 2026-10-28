import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { requireAdmin } from "./lib/auth";

// Read of site config. Public callers (title/favicon/brand on the marketing
// site) only get the branding fields; signed-in admins get the full row
// (contact email, owner name, onboarding state) for the Settings UI.
export const get = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("siteSettings").first();
    if (!row) return null;
    if (await getAuthUserId(ctx)) return row;
    return {
      ...row,
      ownerName: undefined,
      contactEmail: undefined,
      onboardedAt: undefined,
    } as typeof row;
  },
});

const FIELDS = {
  siteName: v.optional(v.string()),
  tagline: v.optional(v.string()),
  ownerName: v.optional(v.string()),
  contactEmail: v.optional(v.string()),
  brandColor: v.optional(v.string()),
  themeDefault: v.optional(v.string()),
  logoUrl: v.optional(v.string()),
  faviconUrl: v.optional(v.string()),
  socials: v.optional(v.string()),
  seoDescription: v.optional(v.string()),
  analyticsId: v.optional(v.string()),
  // set true on the final wizard step so the wizard never shows again
  markOnboarded: v.optional(v.boolean()),
};

// Upsert the singleton settings row. Admin-only.
export const upsert = mutation({
  args: FIELDS,
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const { markOnboarded, ...fields } = args;
    // strip undefined so we only patch provided fields
    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields)) {
      if (val !== undefined) patch[k] = val;
    }
    if (markOnboarded) patch.onboardedAt = Date.now();

    const existing = await ctx.db.query("siteSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, patch);
      return existing._id;
    }
    return ctx.db.insert("siteSettings", patch);
  },
});
