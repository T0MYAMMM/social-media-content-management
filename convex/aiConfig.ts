import { ConvexError, v } from "convex/values";
import { action, mutation, query } from "./_generated/server";
import { requireRole, requireRoleInAction } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { summarizeChanges } from "./lib/audit";
import {
  CLAUDE_MODELS,
  DEFAULT_MODEL_ID,
  TEMPERATURE_RANGE_MESSAGE,
  UNKNOWN_MODEL_MESSAGE,
  isAllowedModel,
  isValidTemperature,
  resolveModel,
} from "./lib/aiModels";
import { providerStatus, summarizeUsage } from "./lib/aiStatus";
import { monthStart, dayToIso, utcDay } from "./lib/days";
import { RATE_LIMITS } from "./lib/rateLimit";

// AI configuration (singleton `aiConfig` row) and the AI Config page data.
// Reading the raw row is viewer+ (the copilot actions read it as the caller);
// the page queries and every change are admin+.

export const get = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "viewer");
    return await ctx.db.query("aiConfig").first();
  },
});

/** The model list and the settings in effect (admin+). */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const row = await ctx.db.query("aiConfig").first();
    const stored = row?.model ?? null;
    return {
      models: CLAUDE_MODELS,
      defaultModel: DEFAULT_MODEL_ID,
      /** What chat and idea generation use now. */
      activeModel: resolveModel(stored).id,
      /** Set but no longer on the list (the default is used instead). */
      storedModelInvalid: stored !== null && !isAllowedModel(stored),
      systemOverlay: row?.systemOverlay ?? "",
      /** Used only by models with samplingParams (Haiku 4.5); the 5.x models ignore it. */
      temperature: row?.temperature ?? null,
      retrievalEnabled: row?.retrievalEnabled ?? true,
    };
  },
});

/** Which AI providers are configured (env var presence only; admin+). */
export const providers = action({
  args: {},
  handler: async (ctx) => {
    await requireRoleInAction(ctx, "admin");
    return providerStatus(process.env);
  },
});

/** Requests and tokens today and this month (UTC), per member, plus the rate limits (admin+). */
export const usage = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const today = utcDay(Date.now());
    const first = monthStart(today);
    const rows = await ctx.db
      .query("aiUsage")
      .withIndex("by_day", (q) => q.gte("day", first).lte("day", today))
      .take(5000);
    const { totals, perUser } = summarizeUsage(rows, today, first);
    const members = await Promise.all(
      perUser.map(async (u) => {
        const id = ctx.db.normalizeId("users", u.userId);
        const user = id ? await ctx.db.get(id) : null;
        return { ...u, name: user ? user.name || user.email || null : null, removed: !user };
      }),
    );
    const limits = Object.fromEntries(
      Object.entries(RATE_LIMITS).map(([bucket, windows]) => [
        bucket,
        windows.map((w) => ({ windowSeconds: w.ms / 1000, max: w.max })),
      ]),
    );
    return { today: dayToIso(today), monthStart: dayToIso(first), totals, perUser: members, limits };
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
    const me = await requireRole(ctx, "admin");
    if (args.model !== undefined && !isAllowedModel(args.model)) throw new ConvexError(UNKNOWN_MODEL_MESSAGE);
    if (args.temperature !== undefined && !isValidTemperature(args.temperature)) {
      throw new ConvexError(TEMPERATURE_RANGE_MESSAGE);
    }

    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(args)) {
      if (val !== undefined) patch[k] = val;
    }

    const existing = await ctx.db.query("aiConfig").first();
    const changes = summarizeChanges(existing, patch);
    if (changes.length > 0) {
      await writeAudit(ctx, me, { action: "aiConfig.update", targetType: "aiConfig", changes });
    }
    if (existing) {
      await ctx.db.patch(existing._id, patch);
      return existing._id;
    }
    return ctx.db.insert("aiConfig", patch);
  },
});
