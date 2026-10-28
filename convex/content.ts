import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { PLATFORM, FORMAT, STAGE } from "./schema";
import { requireAdmin } from "./lib/auth";
import {
  canSetStageManually,
  claim,
  isDraft,
  isDue,
  isStalePublishing,
  onFailed,
  onInterrupted,
  onPublished,
  onScheduled,
  onUnscheduled,
  type PublishPatch,
} from "./lib/publishState";
import { validateForPublish } from "./lib/publishValidate";
import { resolveCredentials, type AccountRow } from "./lib/accountTokens";
import { MetaApiError, redactSecrets } from "./lib/metaGraph";
import { openAccountForUse } from "./lib/tokenCrypto";
import { publishToInstagram } from "./lib/instagramApi";
import { publishToThreads } from "./lib/threadsApi";

// Content pipeline + release machine. `stage` is the single status field:
//   ideation | production (drafts) -> scheduled -> publishing -> published | failed
// Transitions live in lib/publishState.ts; platform HTTP in lib/instagramApi.ts
// and lib/threadsApi.ts. The cron (crons.ts) calls publishDue every 5 minutes.

const userError = (e: unknown): unknown => (e instanceof Error ? new ConvexError(e.message) : e);

/** Convex rejects `undefined` in patch values only as "unset"; this keeps that explicit. */
const toPatch = (p: PublishPatch) => p as Partial<Doc<"contentItems">>;

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("contentItems")
      .withIndex("by_createdAt")
      .order("desc")
      .take(300);
  },
});

export const upsert = mutation({
  args: {
    id: v.optional(v.id("contentItems")),
    title: v.string(),
    platform: PLATFORM,
    format: FORMAT,
    caption: v.string(),
    bodyBlocks: v.optional(v.any()),
    mediaAssetIds: v.array(v.string()),
    ideaId: v.optional(v.string()),
    stage: STAGE,
    scheduledAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    externalId: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...data }) => {
    await requireAdmin(ctx);
    if (!id) {
      if (data.stage === "publishing" || data.stage === "failed") {
        throw new ConvexError("New items cannot start as publishing or failed.");
      }
      if (data.stage === "scheduled" && data.scheduledAt === undefined) {
        throw new ConvexError("Pick a publish time to schedule an item.");
      }
      return await ctx.db.insert("contentItems", { ...data, createdAt: Date.now() });
    }

    const existing = await ctx.db.get(id);
    if (!existing) throw new ConvexError("Item not found.");
    if (existing.stage === "publishing") {
      throw new ConvexError("This item is publishing right now — try again in a moment.");
    }
    // Content fields are freely editable. Release fields (stage, schedule,
    // publish result) belong to the release machine: the only stage change
    // allowed here is draft <-> draft. Use schedule / unschedule / setStage.
    const { stage, scheduledAt, publishedAt, externalId, ...content } = data;
    void scheduledAt;
    void publishedAt;
    void externalId;
    await ctx.db.patch(id, isDraft(existing.stage) && isDraft(stage) ? { ...content, stage } : content);
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get(id);
    if (item?.stage === "publishing") throw new ConvexError("This item is publishing right now.");
    await ctx.db.delete(id);
  },
});

export const setStage = mutation({
  args: { id: v.id("contentItems"), stage: STAGE },
  handler: async (ctx, { id, stage }) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    const allowed = canSetStageManually(item, stage);
    if (!allowed.ok) throw new ConvexError(allowed.reason);
    // Manually marking something published (it went out some other way).
    const patch: Partial<Doc<"contentItems">> = { stage, lastError: undefined, nextAttemptAt: undefined };
    if (stage === "scheduled") patch.attempts = 0;
    if (stage === "published" && !item.publishedAt) patch.publishedAt = Date.now();
    await ctx.db.patch(id, patch);
  },
});

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

/** Resolve attached media ids to public image URLs (skipping ones that no longer exist). */
async function resolveMediaUrls(ctx: QueryCtx | MutationCtx, ids: string[]): Promise<string[]> {
  const urls: string[] = [];
  for (const raw of ids) {
    const id = ctx.db.normalizeId("mediaAssets", raw);
    const asset = id ? await ctx.db.get(id) : null;
    if (!asset) continue;
    const url = asset.storageId ? await ctx.storage.getUrl(asset.storageId) : asset.url;
    if (url) urls.push(url);
  }
  return urls;
}

async function preflight(ctx: QueryCtx | MutationCtx, item: Doc<"contentItems">): Promise<string | null> {
  const urls = await resolveMediaUrls(ctx, item.mediaAssetIds);
  return validateForPublish({
    platform: item.platform,
    format: item.format,
    caption: item.caption,
    imageCount: urls.length,
    attachedCount: item.mediaAssetIds.length,
  });
}

export const schedule = mutation({
  args: { id: v.id("contentItems"), scheduledAt: v.number() },
  handler: async (ctx, { id, scheduledAt }) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    if (scheduledAt < Date.now() - 60_000) throw new ConvexError("Pick a time in the future.");
    const problem = await preflight(ctx, item);
    if (problem) throw new ConvexError(problem);
    try {
      await ctx.db.patch(id, toPatch(onScheduled(item, scheduledAt)));
    } catch (e) {
      throw userError(e);
    }
  },
});

export const unschedule = mutation({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    try {
      await ctx.db.patch(id, toPatch(onUnscheduled(item)));
    } catch (e) {
      throw userError(e);
    }
  },
});

// ---------------------------------------------------------------------------
// Release machine — internal pieces
// ---------------------------------------------------------------------------

/** Ids of items that are due right now (cheap read; claiming happens per item). */
export const listDueIds = internalQuery({
  args: { now: v.number(), limit: v.number() },
  handler: async (ctx, { now, limit }): Promise<Id<"contentItems">[]> => {
    const rows = await ctx.db
      .query("contentItems")
      .withIndex("by_stage_scheduledAt", (q) => q.eq("stage", "scheduled").lte("scheduledAt", now))
      .take(200);
    return rows
      .filter((r) => isDue(r, now))
      .slice(0, limit)
      .map((r) => r._id);
  },
});

/**
 * Atomic claim: reads the item and flips it to `publishing` in ONE mutation.
 * Convex serialises conflicting mutations, so of two concurrent runs exactly one
 * sees `scheduled` and wins; the other gets `false`.
 */
export const claimOne = internalMutation({
  args: { id: v.id("contentItems"), force: v.boolean(), now: v.number() },
  handler: async (ctx, { id, force, now }): Promise<boolean> => {
    const item = await ctx.db.get(id);
    if (!item) return false;
    const patch = claim(item, now, force);
    if (!patch) return false;
    await ctx.db.patch(id, toPatch(patch));
    return true;
  },
});

/** Everything the publisher needs, including the account token. Internal only. */
export const getForPublish = internalQuery({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }) => {
    const item = await ctx.db.get(id);
    if (!item) return null;
    const accounts = await ctx.db
      .query("socialAccounts")
      .withIndex("by_platform", (q) => q.eq("platform", item.platform))
      .collect();
    const account =
      accounts.find((a) => a.connected && a.accessToken) ?? accounts.find((a) => a.connected) ?? null;
    return { item, account, imageUrls: await resolveMediaUrls(ctx, item.mediaAssetIds) };
  },
});

export const completePublish = internalMutation({
  args: { id: v.id("contentItems"), externalId: v.string(), permalink: v.optional(v.string()), now: v.number() },
  handler: async (ctx, { id, externalId, permalink, now }) => {
    await ctx.db.patch(id, toPatch(onPublished(now, { externalId, permalink })));
  },
});

export const failPublish = internalMutation({
  args: { id: v.id("contentItems"), message: v.string(), retryable: v.boolean(), now: v.number() },
  handler: async (ctx, { id, message, retryable, now }) => {
    const item = await ctx.db.get(id);
    if (!item) return;
    await ctx.db.patch(id, toPatch(onFailed(item, now, { message, retryable })));
  },
});

/** Items stuck in `publishing` (a crashed run) go to `failed` — never auto-retried, they may have posted. */
export const recoverStale = internalMutation({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const rows = await ctx.db
      .query("contentItems")
      .withIndex("by_stage_scheduledAt", (q) => q.eq("stage", "publishing"))
      .take(50);
    let recovered = 0;
    for (const row of rows) {
      if (!isStalePublishing(row, now)) continue;
      await ctx.db.patch(row._id, toPatch(onInterrupted()));
      recovered++;
    }
    return recovered;
  },
});

type RunResult = { ok: true } | { ok: false; notice: string; skipped?: boolean };

/** Claim one item and publish it. Never throws: failures are recorded on the item. */
async function runPublish(
  ctx: ActionCtx,
  id: Id<"contentItems">,
  force: boolean,
): Promise<RunResult> {
  const now = Date.now();
  const claimed = await ctx.runMutation(internal.content.claimOne, { id, force, now });
  if (!claimed) return { ok: false, skipped: true, notice: "Nothing to publish — the item is not due or is already being published." };

  const fail = async (message: string, retryable: boolean): Promise<RunResult> => {
    await ctx.runMutation(internal.content.failPublish, { id, message, retryable, now: Date.now() });
    return { ok: false, notice: message };
  };

  try {
    const data = await ctx.runQuery(internal.content.getForPublish, { id });
    if (!data) return await fail("Item no longer exists.", false);
    const { item, account, imageUrls } = data;

    const problem = validateForPublish({
      platform: item.platform,
      format: item.format,
      caption: item.caption,
      imageCount: imageUrls.length,
      attachedCount: item.mediaAssetIds.length,
    });
    if (problem) return await fail(problem, false);
    if (!account) {
      const label = item.platform === "instagram" ? "Instagram" : "Threads";
      return await fail(`No connected ${label} account — connect one from Accounts.`, false);
    }
    const opened = await openAccountForUse(account, process.env, (u) =>
      ctx.runMutation(internal.accounts.setSealedToken, { id: account._id, ...u }),
    );
    if (!opened.ok) return await fail(opened.reason, false);
    const cred = resolveCredentials(opened.account as AccountRow, process.env);
    if (!cred.ok) return await fail(cred.reason, false);

    const input = { caption: item.caption, imageUrls };
    const result =
      item.platform === "instagram"
        ? await publishToInstagram({ fetch }, cred.creds, input)
        : await publishToThreads({ fetch }, cred.creds, input);

    await ctx.runMutation(internal.content.completePublish, {
      id,
      externalId: result.id,
      permalink: result.permalink,
      now: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof MetaApiError) return await fail(err.message, err.retryable);
    // Unknown failure: record it but do not auto-retry (we cannot tell whether it posted).
    return await fail(redactSecrets(err instanceof Error ? err.message : "Unexpected publishing error."), false);
  }
}

/** Publish one item immediately (also the "Retry" button: failed items restart at attempt 1). */
export const publishNow = action({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }): Promise<RunResult> => {
    await requireAdmin(ctx);
    return await runPublish(ctx, id, true);
  },
});

const MAX_PER_RUN = 5;

/** Cron entry point: publish every item that is due. Safe to overlap — claiming is atomic. */
export const publishDue = internalAction({
  args: {},
  handler: async (ctx): Promise<{ recovered: number; published: number; failed: number; skipped: number }> => {
    const recovered = await ctx.runMutation(internal.content.recoverStale, { now: Date.now() });
    const ids = await ctx.runQuery(internal.content.listDueIds, { now: Date.now(), limit: MAX_PER_RUN });
    let published = 0;
    let failed = 0;
    let skipped = 0; // claimed by a concurrent run first
    for (const id of ids) {
      const res = await runPublish(ctx, id, false);
      if (res.ok) published++;
      else if (res.skipped) skipped++;
      else failed++;
    }
    return { recovered, published, failed, skipped };
  },
});
