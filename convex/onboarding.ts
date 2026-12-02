import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";
import { providerStatus } from "./lib/aiStatus";
import { INVITE_TTL_MS } from "./lib/invites";
import type { Role } from "./lib/roles";
import {
  UNKNOWN_ARTICLE_MESSAGE,
  UNKNOWN_TOUR_MESSAGE,
  accountConnected,
  addId,
  aiConfigured,
  brandDone,
  buildSteps,
  completeTourLists,
  isArticleId,
  isTourId,
  resolveProgress,
  skipTourLists,
  stepsForRole,
  tourStepDone,
  welcomeBackfillAction,
  workspaceDone,
  ARTICLE_IDS,
  type ChecklistStep,
  type OnboardingProgress,
  type StepFlags,
  type StepId,
} from "./lib/onboarding";

// Getting-started checklist, product tours and help articles read (lib/onboarding.ts).
// Every member (viewer+) reads and writes only their own progress row.

type Row = Doc<"onboardingProgress">;
type Patch = Partial<Omit<Row, "_id" | "_creationTime" | "userId">>;
type Stage = Doc<"contentItems">["stage"];

async function loadRow(ctx: QueryCtx, userId: Id<"users">): Promise<Row | null> {
  return await ctx.db
    .query("onboardingProgress")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

/** Apply `patch` to the caller's row (created on first write); returns the new progress. */
async function save(ctx: MutationCtx, userId: Id<"users">, row: Row | null, patch: Patch): Promise<OnboardingProgress> {
  const next = { ...patch, updatedAt: Date.now() };
  if (row) {
    await ctx.db.patch(row._id, next);
  } else {
    // A cleared field (undefined) is simply left out of a new row.
    const fresh = Object.fromEntries(Object.entries(next).filter(([, val]) => val !== undefined)) as typeof next;
    await ctx.db.insert("onboardingProgress", { toursDone: [], toursSkipped: [], articlesRead: [], ...fresh, userId });
  }
  return resolveProgress({ ...row, ...next });
}

/** One indexed lookup per stage: does any content item sit in one of `stages`? */
async function anyItemIn(ctx: QueryCtx, stages: Stage[]): Promise<boolean> {
  for (const stage of stages) {
    const hit = await ctx.db
      .query("contentItems")
      .withIndex("by_stage_scheduledAt", (q) => q.eq("stage", stage))
      .first();
    if (hit) return true;
  }
  return false;
}

async function anyAccountConnected(ctx: QueryCtx): Promise<boolean> {
  for (const platform of ["instagram", "threads"] as const) {
    const hit = await ctx.db
      .query("socialAccounts")
      .withIndex("by_platform", (q) => q.eq("platform", platform))
      .filter((q) => q.and(q.eq(q.field("connected"), true), q.neq(q.field("platformUserId"), undefined)))
      .first();
    if (hit && accountConnected(hit)) return true;
  }
  return false;
}

/**
 * More than one member, or an invite that is still pending: not accepted, not
 * revoked and not yet expired. `Date.now()` is read when the query runs, and
 * Convex re-runs a query only when data it read changes, so an invite that
 * expires while Pulse is open keeps counting until then (or a reload). That is
 * fine for a checklist hint; access checks never rely on it.
 */
async function hasTeam(ctx: QueryCtx): Promise<boolean> {
  if ((await ctx.db.query("users").take(2)).length > 1) return true;
  const now = Date.now();
  // Invites live INVITE_TTL_MS (lib/invites.ts), so a pending one was created within that range.
  const pending = await ctx.db
    .query("invites")
    .withIndex("by_createdAt", (q) => q.gt("createdAt", now - INVITE_TTL_MS))
    .filter((q) =>
      q.and(q.eq(q.field("acceptedAt"), undefined), q.eq(q.field("revokedAt"), undefined), q.gt(q.field("expiresAt"), now)),
    )
    .first();
  return pending !== null;
}

/** Whether one step is done. Each check is a handful of indexed `.first()` reads. */
async function stepDone(ctx: QueryCtx, id: StepId, row: Row | null): Promise<boolean> {
  switch (id) {
    case "workspace":
      return workspaceDone(await ctx.db.query("siteSettings").first());
    case "brand":
      return brandDone(await ctx.db.query("brandProfile").first());
    case "account":
      return await anyAccountConnected(ctx);
    case "ai":
      return aiConfigured(providerStatus(process.env).providers);
    case "team":
      return await hasTeam(ctx);
    case "idea":
      return (await ctx.db.query("contentIdeas").withIndex("by_createdAt").first()) !== null;
    case "draft":
      return await anyItemIn(ctx, ["ideation", "production"]);
    case "scheduled":
      return await anyItemIn(ctx, ["scheduled", "publishing", "published"]);
    case "tour":
    case "tourIdeas":
    case "tourStudio":
    case "tourCalendar":
      return tourStepDone(id, resolveProgress(row).toursDone);
  }
}

/**
 * Your getting-started checklist: the steps for your role and whether each is
 * done. A dismissed checklist returns no steps (nothing shows them), so it
 * costs one read.
 */
export const checklist = query({
  args: {},
  handler: async (ctx): Promise<{ role: Role; dismissed: boolean; steps: ChecklistStep[] }> => {
    const me = await requireRole(ctx, "viewer");
    const row = await loadRow(ctx, me.userId);
    if (row?.checklistDismissedAt !== undefined) return { role: me.role, dismissed: true, steps: [] };
    const flags: StepFlags = {};
    for (const id of stepsForRole(me.role)) flags[id] = await stepDone(ctx, id, row);
    return { role: me.role, dismissed: false, steps: buildSteps(me.role, flags) };
  },
});

/** Your onboarding progress, defaults filled in when nothing is stored yet. */
export const progress = query({
  args: {},
  handler: async (ctx): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    return resolveProgress(await loadRow(ctx, me.userId));
  },
});

/** Record that you saw the welcome dialog (the first time is kept). */
export const markWelcomeSeen = mutation({
  args: {},
  handler: async (ctx): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    const row = await loadRow(ctx, me.userId);
    return await save(ctx, me.userId, row, { welcomeSeenAt: row?.welcomeSeenAt ?? Date.now() });
  },
});

/** Hide or show your getting-started checklist. */
export const setChecklistDismissed = mutation({
  args: { dismissed: v.boolean() },
  handler: async (ctx, { dismissed }): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    const row = await loadRow(ctx, me.userId);
    const checklistDismissedAt = dismissed ? (row?.checklistDismissedAt ?? Date.now()) : undefined;
    return await save(ctx, me.userId, row, { checklistDismissedAt });
  },
});

function tourIdOrThrow(tourId: string) {
  if (!isTourId(tourId)) throw new ConvexError(UNKNOWN_TOUR_MESSAGE);
  return tourId;
}

/** Mark a tour finished (clears an earlier skip). */
export const completeTour = mutation({
  args: { tourId: v.string() },
  handler: async (ctx, args): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    const tourId = tourIdOrThrow(args.tourId);
    const row = await loadRow(ctx, me.userId);
    return await save(ctx, me.userId, row, completeTourLists(row, tourId));
  },
});

/** Mark a tour skipped so it does not auto-start again (no-op when already done). */
export const skipTour = mutation({
  args: { tourId: v.string() },
  handler: async (ctx, args): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    const tourId = tourIdOrThrow(args.tourId);
    const row = await loadRow(ctx, me.userId);
    return await save(ctx, me.userId, row, skipTourLists(row, tourId));
  },
});

/** Forget every finished and skipped tour so they auto-start again. */
export const resetTours = mutation({
  args: {},
  handler: async (ctx): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    return await save(ctx, me.userId, await loadRow(ctx, me.userId), { toursDone: [], toursSkipped: [] });
  },
});

/** Mark a help article read. */
export const markArticleRead = mutation({
  args: { articleId: v.string() },
  handler: async (ctx, { articleId }): Promise<OnboardingProgress> => {
    const me = await requireRole(ctx, "viewer");
    if (!isArticleId(articleId)) throw new ConvexError(UNKNOWN_ARTICLE_MESSAGE);
    const row = await loadRow(ctx, me.userId);
    return await save(ctx, me.userId, row, { articlesRead: addId(row?.articlesRead, articleId, ARTICLE_IDS) });
  },
});

const BACKFILL_BATCH = 100;

/**
 * One-time deploy step: mark the welcome dialog as seen for every member who
 * existed before it shipped, so they are not greeted as newcomers. Idempotent
 * (rows that already have welcomeSeenAt are left alone). Processes one page of
 * users and schedules itself for the next; members created after the first
 * run started are skipped, so new invitees still get their welcome.
 *
 *   npx convex run onboarding:backfillWelcomeSeen
 */
export const backfillWelcomeSeen = internalMutation({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    startedAt: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ inserted: number; patched: number; done: boolean }> => {
    const startedAt = args.startedAt ?? Date.now();
    const page = await ctx.db
      .query("users")
      .withIndex("by_creation_time", (q) => q.lte("_creationTime", startedAt))
      .paginate({ cursor: args.cursor ?? null, numItems: BACKFILL_BATCH });
    let inserted = 0;
    let patched = 0;
    for (const user of page.page) {
      const row = await loadRow(ctx, user._id);
      const action = welcomeBackfillAction(row);
      if (action === "skip") continue;
      await save(ctx, user._id, row, { welcomeSeenAt: startedAt });
      if (action === "insert") inserted += 1;
      else patched += 1;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.onboarding.backfillWelcomeSeen, {
        cursor: page.continueCursor,
        startedAt,
      });
    }
    return { inserted, patched, done: page.isDone };
  },
});
