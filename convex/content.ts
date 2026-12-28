import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { PLATFORM, FORMAT, STAGE } from "./schema";
import { requireRole, requireRoleInAction } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { emitWebhook } from "./lib/webhookEmit";
import { postEventData } from "./lib/webhooks";
import {
  AMBIGUOUS_CONFIRM_NOTICE,
  canSetStageManually,
  claim,
  isDraft,
  newItemStageProblem,
  isDue,
  isStalePublishing,
  needsAmbiguousConfirm,
  onFailed,
  onInterrupted,
  onPostedNotRecorded,
  onPublished,
  onScheduled,
  onUnscheduled,
  platformLabel,
  postedNotRecordedMessage,
  type PublishPatch,
} from "./lib/publishState";
import { classifyPublishFailure, type PublishFailure, type PublishPhase } from "./lib/publishOutcome";
import { pickPublishAccount } from "./lib/publishAccount";
import { validateForPublish } from "./lib/publishValidate";
import { storedContentType } from "./lib/storedFile";
import { resolveCredentials, type AccountRow } from "./lib/accountTokens";
import { openAccountForUse } from "./lib/tokenCrypto";
import { publishToInstagram, type PublishResult } from "./lib/instagramApi";
import { publishToThreads } from "./lib/threadsApi";

// Content pipeline + release machine. `stage` is the single status field:
//   ideation | production (drafts) -> scheduled -> publishing -> published | failed
// Transitions live in lib/publishState.ts; platform HTTP in lib/instagramApi.ts
// and lib/threadsApi.ts. The cron (crons.ts) calls publishDue every 5 minutes.

const userError = (e: unknown): unknown => (e instanceof Error ? new ConvexError(e.message) : e);

/** Convex rejects `undefined` in patch values only as "unset"; this keeps that explicit. */
const toPatch = (p: PublishPatch) => p as Partial<Doc<"contentItems">>;

const isoOrUndefined = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

/** Queue a post.* webhook with the item as it is after the change. */
async function emitPostEvent(
  ctx: MutationCtx,
  event: "post.published" | "post.failed" | "post.scheduled",
  id: Id<"contentItems">,
  actor?: Id<"users">,
): Promise<void> {
  const item = await ctx.db.get(id);
  if (item) await emitWebhook(ctx, event, postEventData(item), actor);
}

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
    await requireRole(ctx, "editor");
    if (!id) {
      const problem = newItemStageProblem(data.stage);
      if (problem) throw new ConvexError(problem);
      // Release fields are set by the release machine, never on create.
      const { scheduledAt, publishedAt, externalId, ...draft } = data;
      void scheduledAt;
      void publishedAt;
      void externalId;
      return await ctx.db.insert("contentItems", { ...draft, createdAt: Date.now() });
    }

    const existing = await ctx.db.get(id);
    if (!existing) throw new ConvexError("Item not found.");
    if (existing.stage === "publishing") {
      throw new ConvexError("This item is publishing right now. Try again in a moment.");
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
    const me = await requireRole(ctx, "editor");
    const item = await ctx.db.get(id);
    if (item?.stage === "publishing") throw new ConvexError("This item is publishing right now.");
    await ctx.db.delete(id);
    if (item) {
      await writeAudit(ctx, me, {
        action: "content.delete",
        targetType: "content",
        targetId: id,
        targetLabel: item.title,
        summary: { key: "deletedItem", params: { platform: item.platform, format: item.format, stage: item.stage } },
      });
    }
  },
});

export const setStage = mutation({
  args: { id: v.id("contentItems"), stage: STAGE },
  handler: async (ctx, { id, stage }) => {
    const me = await requireRole(ctx, "editor");
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    const allowed = canSetStageManually(item, stage);
    if (!allowed.ok) throw new ConvexError(allowed.reason);
    // Manually marking something published (it went out some other way).
    // canSetStageManually only lets an ambiguous failure go to `published`, so
    // clearing the flag here is always the user's "yes, it is live".
    const patch: Partial<Doc<"contentItems">> = {
      stage,
      lastError: undefined,
      nextAttemptAt: undefined,
      failureAmbiguous: undefined,
    };
    if (stage === "scheduled") patch.attempts = 0;
    if (stage === "published" && !item.publishedAt) patch.publishedAt = Date.now();
    await ctx.db.patch(id, patch);
    if (stage === "scheduled" && item.stage !== "scheduled") await emitPostEvent(ctx, "post.scheduled", id, me.userId);
    if (stage === "published" && item.stage !== "published") await emitPostEvent(ctx, "post.published", id, me.userId);
    if (stage === "published") {
      await writeAudit(ctx, me, {
        action: "content.markPublished",
        targetType: "content",
        targetId: id,
        targetLabel: item.title,
        changes: [{ field: "stage", before: item.stage, after: "published" }],
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

type ResolvedImage = { url: string; contentType: string | null };

/** Resolve attached media ids to public images (skipping ones that no longer exist). */
async function resolveMedia(ctx: QueryCtx | MutationCtx, ids: string[]): Promise<ResolvedImage[]> {
  const images: ResolvedImage[] = [];
  for (const raw of ids) {
    const id = ctx.db.normalizeId("mediaAssets", raw);
    const asset = id ? await ctx.db.get(id) : null;
    if (!asset) continue;
    const url = asset.storageId ? await ctx.storage.getUrl(asset.storageId) : asset.url;
    if (url) images.push({ url, contentType: await storedContentType(ctx, asset.storageId) });
  }
  return images;
}

async function preflight(ctx: QueryCtx | MutationCtx, item: Doc<"contentItems">): Promise<string | null> {
  const images = await resolveMedia(ctx, item.mediaAssetIds);
  return validateForPublish({
    platform: item.platform,
    format: item.format,
    caption: item.caption,
    imageCount: images.length,
    attachedCount: item.mediaAssetIds.length,
    imageTypes: images.map((i) => i.contentType),
  });
}

/**
 * Schedule (or reschedule) an item. `confirmAmbiguous: true` is required to
 * reschedule an ambiguous failure (one that may already be live).
 */
export const schedule = mutation({
  args: { id: v.id("contentItems"), scheduledAt: v.number(), confirmAmbiguous: v.optional(v.boolean()) },
  handler: async (ctx, { id, scheduledAt, confirmAmbiguous }) => {
    const me = await requireRole(ctx, "editor");
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    if (scheduledAt < Date.now() - 60_000) throw new ConvexError("Pick a time in the future.");
    const problem = await preflight(ctx, item);
    if (problem) throw new ConvexError(problem);
    try {
      await ctx.db.patch(id, toPatch(onScheduled(item, scheduledAt, confirmAmbiguous ?? false)));
    } catch (e) {
      throw userError(e);
    }
    await emitPostEvent(ctx, "post.scheduled", id, me.userId);
    await writeAudit(ctx, me, {
      action: "content.schedule",
      targetType: "content",
      targetId: id,
      targetLabel: item.title,
      changes: [
        { field: "stage", before: item.stage, after: "scheduled" },
        { field: "scheduledAt", before: isoOrUndefined(item.scheduledAt), after: new Date(scheduledAt).toISOString() },
      ],
    });
  },
});

export const unschedule = mutation({
  args: { id: v.id("contentItems") },
  handler: async (ctx, { id }) => {
    const me = await requireRole(ctx, "editor");
    const item = await ctx.db.get(id);
    if (!item) throw new ConvexError("Item not found.");
    try {
      await ctx.db.patch(id, toPatch(onUnscheduled(item)));
    } catch (e) {
      throw userError(e);
    }
    await writeAudit(ctx, me, {
      action: "content.unschedule",
      targetType: "content",
      targetId: id,
      targetLabel: item.title,
      changes: [{ field: "stage", before: item.stage, after: "production" }],
    });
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
 * sees `scheduled` and wins; the other gets `claimed: false`. `needsConfirm`
 * means the item is an ambiguous failure and the caller did not confirm.
 */
export const claimOne = internalMutation({
  args: { id: v.id("contentItems"), force: v.boolean(), now: v.number(), confirmAmbiguous: v.optional(v.boolean()) },
  handler: async (ctx, { id, force, now, confirmAmbiguous }): Promise<{ claimed: boolean; needsConfirm: boolean }> => {
    const item = await ctx.db.get(id);
    if (!item) return { claimed: false, needsConfirm: false };
    const confirmed = confirmAmbiguous ?? false;
    if (needsAmbiguousConfirm(item, force, confirmed)) return { claimed: false, needsConfirm: true };
    const patch = claim(item, now, force, confirmed);
    if (!patch) return { claimed: false, needsConfirm: false };
    await ctx.db.patch(id, toPatch(patch));
    return { claimed: true, needsConfirm: false };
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
    const account = pickPublishAccount(accounts, (a) => !!a.accessToken);
    return { item, account, images: await resolveMedia(ctx, item.mediaAssetIds) };
  },
});

export const completePublish = internalMutation({
  args: { id: v.id("contentItems"), externalId: v.string(), permalink: v.optional(v.string()), now: v.number() },
  handler: async (ctx, { id, externalId, permalink, now }) => {
    await ctx.db.patch(id, toPatch(onPublished(now, { externalId, permalink })));
    await emitPostEvent(ctx, "post.published", id);
  },
});

export const failPublish = internalMutation({
  args: {
    id: v.id("contentItems"),
    message: v.string(),
    retryable: v.boolean(),
    ambiguous: v.optional(v.boolean()),
    now: v.number(),
  },
  handler: async (ctx, { id, message, retryable, ambiguous, now }) => {
    const item = await ctx.db.get(id);
    // Never turn a recorded success back into a failure.
    if (!item || item.stage === "published") return;
    const patch = onFailed(item, now, { message, retryable, ambiguous });
    await ctx.db.patch(id, toPatch(patch));
    // A retry goes back to "scheduled" quietly; only the final failure is an event.
    if (patch.stage === "failed") await emitPostEvent(ctx, "post.failed", id);
  },
});

/** The platform returned a post id but completePublish failed: keep the id, flag the item. */
export const markPostedNotRecorded = internalMutation({
  args: { id: v.id("contentItems"), externalId: v.string(), permalink: v.optional(v.string()) },
  handler: async (ctx, { id, externalId, permalink }) => {
    const item = await ctx.db.get(id);
    if (!item || item.stage === "published") return;
    await ctx.db.patch(id, toPatch(onPostedNotRecorded(item.platform, { externalId, permalink })));
    await emitPostEvent(ctx, "post.failed", id);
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
      await emitPostEvent(ctx, "post.failed", row._id);
      recovered++;
    }
    return recovered;
  },
});

/**
 * Result of a publish run. `needsConfirm` (with `skipped`) means the item is an
 * ambiguous failure: call publishNow again with `confirmAmbiguous: true` once
 * the user has checked the account.
 */
type RunResult = { ok: true } | { ok: false; notice: string; skipped?: boolean; needsConfirm?: boolean };

/**
 * Record a returned post id. Retries completePublish once; if that still fails,
 * stores the id on the item as an ambiguous failure so it is never lost and
 * never silently retried.
 */
async function recordPublished(
  ctx: ActionCtx,
  id: Id<"contentItems">,
  platform: Doc<"contentItems">["platform"],
  result: PublishResult,
): Promise<RunResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ctx.runMutation(internal.content.completePublish, {
        id,
        externalId: result.id,
        permalink: result.permalink,
        now: Date.now(),
      });
      return { ok: true };
    } catch {
      // fall through: retry once, then record it as posted-but-not-recorded
    }
  }
  try {
    await ctx.runMutation(internal.content.markPostedNotRecorded, {
      id,
      externalId: result.id,
      permalink: result.permalink,
    });
  } catch {
    // Last resort: the claim goes stale and recoverStale flags it ambiguous.
    // Post ids are not secrets; logging one lets the owner reconcile by hand.
    console.error(`content ${id}: posted on ${platform} as ${result.id} but could not be recorded`);
  }
  return { ok: false, notice: postedNotRecordedMessage(platform) };
}

/** Claim one item and publish it. Never throws: failures are recorded on the item. */
async function runPublish(
  ctx: ActionCtx,
  id: Id<"contentItems">,
  force: boolean,
  confirmAmbiguous = false,
): Promise<RunResult> {
  const now = Date.now();
  const claimed = await ctx.runMutation(internal.content.claimOne, { id, force, now, confirmAmbiguous });
  if (claimed.needsConfirm) return { ok: false, skipped: true, needsConfirm: true, notice: AMBIGUOUS_CONFIRM_NOTICE };
  if (!claimed.claimed) return { ok: false, skipped: true, notice: "Nothing to publish: the item is not due or is already being published." };

  const fail = async ({ message, retryable, ambiguous }: PublishFailure): Promise<RunResult> => {
    await ctx.runMutation(internal.content.failPublish, { id, message, retryable, ambiguous, now: Date.now() });
    return { ok: false, notice: message };
  };
  const plain = (message: string): PublishFailure => ({ message, retryable: false, ambiguous: false });

  let phase: PublishPhase = "prepare";
  let platform: Doc<"contentItems">["platform"] | undefined;
  let result: PublishResult;
  try {
    const data = await ctx.runQuery(internal.content.getForPublish, { id });
    if (!data) return await fail(plain("Item no longer exists."));
    const { item, account, images } = data;
    platform = item.platform;

    const problem = validateForPublish({
      platform: item.platform,
      format: item.format,
      caption: item.caption,
      imageCount: images.length,
      attachedCount: item.mediaAssetIds.length,
      imageTypes: images.map((i) => i.contentType),
    });
    if (problem) return await fail(plain(problem));
    if (!account) {
      return await fail(plain(`No connected ${platformLabel(item.platform)} account. Connect one from Accounts.`));
    }
    const opened = await openAccountForUse(account, process.env, (u) =>
      ctx.runMutation(internal.accounts.setSealedToken, { id: account._id, ...u }),
    );
    if (!opened.ok) return await fail(plain(opened.reason));
    const cred = resolveCredentials(opened.account as AccountRow, process.env);
    if (!cred.ok) return await fail(plain(cred.reason));

    const input = { caption: item.caption, imageUrls: images.map((i) => i.url) };
    phase = "publish"; // from here on an unknown error may mean it went out
    result =
      item.platform === "instagram"
        ? await publishToInstagram({ fetch }, cred.creds, input)
        : await publishToThreads({ fetch }, cred.creds, input);
  } catch (err) {
    return await fail(classifyPublishFailure(phase, err, platform));
  }
  // Outside the try: a recording failure must never be reported as a publish failure.
  return await recordPublished(ctx, id, platform, result);
}

/**
 * Publish one item immediately (also the "Retry" button: failed items restart at
 * attempt 1). An ambiguous failure (`failureAmbiguous` on the item) is refused
 * with `needsConfirm: true` unless `confirmAmbiguous: true` is passed.
 */
export const publishNow = action({
  args: { id: v.id("contentItems"), confirmAmbiguous: v.optional(v.boolean()) },
  handler: async (ctx, { id, confirmAmbiguous }): Promise<RunResult> => {
    const me = await requireRoleInAction(ctx, "editor");
    const result = await runPublish(ctx, id, true, confirmAmbiguous ?? false);
    if (result.ok || !result.skipped) {
      await ctx.runMutation(internal.audit.record, {
        actorId: me.userId,
        actorRole: me.role,
        action: result.ok ? "content.publish" : "content.publishFailed",
        targetType: "content",
        targetId: id,
        summaryKey: result.ok ? undefined : "serverMessage",
        summaryParams: result.ok ? undefined : { message: result.notice },
      });
    }
    return result;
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
