// Pure status machine for the release pipeline. No Convex imports: the claim /
// success / failure transitions are plain functions over a small item shape so
// they can be unit tested and reused by the mutations in ../content.ts.
//
//   ideation|production ──schedule──▶ scheduled ──claim──▶ publishing ──┬─▶ published
//                                         ▲                              ├─▶ scheduled (retry, backoff)
//                                         └──────────retry───────────────┴─▶ failed
//
// `stage` is the single source of truth. "draft" == ideation | production.
//
// Ambiguous failures: `failureAmbiguous` marks a failed item that may already be
// live (the publish request went out but the outcome is unknown, or it posted
// and Cadence could not record it). Such items are never picked up by the cron
// and can only be re-published / re-scheduled with an explicit confirmation, or
// marked published by hand. The flag is cleared on a confirmed claim/schedule
// and on success.

export type ItemStage =
  | "ideation"
  | "production"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";

export type PublishableItem = {
  stage: ItemStage;
  scheduledAt?: number;
  attempts?: number;
  nextAttemptAt?: number;
  publishingStartedAt?: number;
  externalId?: string;
  failureAmbiguous?: boolean;
};

/** Fields the machine may write. `undefined` means "clear the field". */
export type PublishPatch = {
  stage?: ItemStage;
  scheduledAt?: number | undefined;
  attempts?: number | undefined;
  nextAttemptAt?: number | undefined;
  publishingStartedAt?: number | undefined;
  lastError?: string | undefined;
  publishedAt?: number | undefined;
  externalId?: string | undefined;
  permalink?: string | undefined;
  failureAmbiguous?: boolean | undefined;
};

export const MAX_ATTEMPTS = 3;
/** Wait after failed attempt n (1-based) before the next one. */
export const BACKOFF_MS = [5 * 60_000, 15 * 60_000] as const;
/** A "publishing" claim older than this is considered interrupted. */
export const STALE_PUBLISHING_MS = 15 * 60_000;

/** Shown when a caller tries to re-publish / re-schedule an ambiguous failure without confirming. */
export const AMBIGUOUS_CONFIRM_NOTICE =
  "This post may already be live. Check the account on the platform, then confirm to publish it again.";
/** Shown when a manual move would re-queue (or hide) an ambiguous failure. */
export const AMBIGUOUS_LOCKED_REASON =
  "Cadence could not confirm whether this was posted. Check the account: if it is live, mark it published; otherwise retry or reschedule and confirm.";

export const platformLabel = (platform: "instagram" | "threads"): string =>
  platform === "instagram" ? "Instagram" : "Threads";

/** lastError for an item the platform accepted but Cadence failed to record. */
export const postedNotRecordedMessage = (platform: "instagram" | "threads"): string =>
  `Posted on ${platformLabel(platform)} but Cadence could not record it. Check the account before retrying.`;

export const isDraft = (stage: ItemStage): boolean => stage === "ideation" || stage === "production";

export const NEW_ITEM_STAGE_MESSAGE = "New items start as drafts. Schedule or publish them from Studio.";

/**
 * Why a new item can't be created in `stage`, or null. Items are created as
 * drafts; scheduling and publishing go through schedule / setStage, which run
 * the preflight, audit and webhooks.
 */
export function newItemStageProblem(stage: ItemStage): string | null {
  return isDraft(stage) ? null : NEW_ITEM_STAGE_MESSAGE;
}

/** Stages from which an item may be (re)scheduled. */
export function canSchedule(stage: ItemStage): boolean {
  return isDraft(stage) || stage === "scheduled" || stage === "failed";
}

/** Stages from which "publish now" may claim an item. */
export function canPublishNow(stage: ItemStage): boolean {
  return canSchedule(stage);
}

/** True when the cron should pick this item up. */
export function isDue(item: PublishableItem, now: number): boolean {
  if (item.failureAmbiguous) return false; // may already be live: never automatic
  if (item.stage !== "scheduled" || item.scheduledAt === undefined) return false;
  if (item.scheduledAt > now) return false;
  return item.nextAttemptAt === undefined || item.nextAttemptAt <= now;
}

/** True when a "publishing" claim has been held so long it must have been interrupted. */
export function isStalePublishing(item: PublishableItem, now: number): boolean {
  return (
    item.stage === "publishing" &&
    (item.publishingStartedAt === undefined || now - item.publishingStartedAt > STALE_PUBLISHING_MS)
  );
}

/**
 * True when a claim is refused only because the item is an ambiguous failure
 * that needs the caller's explicit confirmation (publish-now with confirm).
 */
export function needsAmbiguousConfirm(item: PublishableItem, force: boolean, confirmAmbiguous: boolean): boolean {
  return Boolean(item.failureAmbiguous) && !(force && confirmAmbiguous);
}

/**
 * Atomic claim: returns the patch that flips an item to `publishing`, or null
 * when it cannot be claimed. Callers run this inside ONE mutation, reading the
 * item and writing the patch, so two concurrent runs cannot both win.
 * `force` (publish-now / retry) skips the due-time check but not the stage check.
 * Ambiguous failures need `force` AND `confirmAmbiguous`; the cron never claims them.
 */
export function claim(
  item: PublishableItem,
  now: number,
  force = false,
  confirmAmbiguous = false,
): PublishPatch | null {
  if (needsAmbiguousConfirm(item, force, confirmAmbiguous)) return null;
  const ok = force ? canPublishNow(item.stage) : isDue(item, now);
  if (!ok) return null;
  return {
    stage: "publishing",
    // "Publish now" means due now: a retryable failure is then retried by the
    // cron after backoff instead of waiting for the original (future) time.
    ...(force ? { scheduledAt: Math.min(item.scheduledAt ?? now, now) } : {}),
    attempts: (force && item.stage === "failed" ? 0 : (item.attempts ?? 0)) + 1,
    publishingStartedAt: now,
    nextAttemptAt: undefined,
    lastError: undefined,
    failureAmbiguous: undefined,
  };
}

export function onPublished(
  now: number,
  result: { externalId: string; permalink?: string },
): PublishPatch {
  return {
    stage: "published",
    publishedAt: now,
    externalId: result.externalId,
    permalink: result.permalink,
    publishingStartedAt: undefined,
    nextAttemptAt: undefined,
    lastError: undefined,
    failureAmbiguous: undefined,
  };
}

/**
 * Failure transition. Retryable errors go back to `scheduled` with backoff until
 * MAX_ATTEMPTS. An `ambiguous` failure (it may have posted) is never retried and
 * is flagged so only a confirmed retry can publish it again.
 */
export function onFailed(
  item: PublishableItem,
  now: number,
  error: { message: string; retryable: boolean; ambiguous?: boolean },
): PublishPatch {
  const attempts = item.attempts ?? 1;
  const lastError = error.message.slice(0, 500);
  if (error.ambiguous) {
    return {
      stage: "failed",
      lastError,
      failureAmbiguous: true,
      nextAttemptAt: undefined,
      publishingStartedAt: undefined,
    };
  }
  if (error.retryable && attempts < MAX_ATTEMPTS) {
    const wait = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
    return {
      stage: "scheduled",
      lastError,
      nextAttemptAt: now + wait,
      publishingStartedAt: undefined,
    };
  }
  return {
    stage: "failed",
    lastError,
    nextAttemptAt: undefined,
    publishingStartedAt: undefined,
  };
}

/** Failure patch for an interrupted claim. Never auto-retried: it may have posted. */
export function onInterrupted(): PublishPatch {
  return {
    stage: "failed",
    lastError:
      "Publishing was interrupted before it finished. Check the account on the platform to make sure it was not posted, then retry.",
    failureAmbiguous: true,
    publishingStartedAt: undefined,
    nextAttemptAt: undefined,
  };
}

/**
 * The platform returned a post id but recording success failed. Keep the id and
 * permalink so nothing is lost, and flag the item: it IS live.
 */
export function onPostedNotRecorded(
  platform: "instagram" | "threads",
  result: { externalId: string; permalink?: string },
): PublishPatch {
  return {
    stage: "failed",
    lastError: postedNotRecordedMessage(platform),
    failureAmbiguous: true,
    externalId: result.externalId,
    permalink: result.permalink,
    publishingStartedAt: undefined,
    nextAttemptAt: undefined,
  };
}

/**
 * Patch for scheduling (or rescheduling) an item. Throws a user-facing message
 * when not allowed. An ambiguous failure needs `confirmAmbiguous`, which clears the flag.
 */
export function onScheduled(item: PublishableItem, scheduledAt: number, confirmAmbiguous = false): PublishPatch {
  if (item.failureAmbiguous && !confirmAmbiguous) throw new Error(AMBIGUOUS_CONFIRM_NOTICE);
  if (!canSchedule(item.stage)) {
    throw new Error(
      item.stage === "publishing"
        ? "This item is publishing right now."
        : "This item is already published.",
    );
  }
  return {
    stage: "scheduled",
    scheduledAt,
    attempts: 0,
    nextAttemptAt: undefined,
    lastError: undefined,
    failureAmbiguous: undefined,
  };
}

/** Patch for pulling an item back out of the schedule. Ambiguous failures stay put (see AMBIGUOUS_LOCKED_REASON). */
export function onUnscheduled(item: PublishableItem): PublishPatch {
  if (item.failureAmbiguous) throw new Error(AMBIGUOUS_LOCKED_REASON);
  if (item.stage !== "scheduled" && item.stage !== "failed") {
    throw new Error("Only scheduled or failed items can be unscheduled.");
  }
  return { stage: "production", nextAttemptAt: undefined, lastError: undefined, attempts: 0 };
}

/**
 * Whether a manual drag/stage change is allowed. Publishing/failed/published
 * transitions are owned by the machine; `scheduled` needs a time first.
 */
export function canSetStageManually(
  item: PublishableItem,
  target: ItemStage,
): { ok: true } | { ok: false; reason: string } {
  if (item.stage === "publishing") return { ok: false, reason: "This item is publishing right now." };
  // The only manual way out of an ambiguous failure is "it went out: mark it published".
  if (item.failureAmbiguous && target !== "published") return { ok: false, reason: AMBIGUOUS_LOCKED_REASON };
  if (item.stage === "published" && item.externalId && target !== "published") {
    // Moving a really-posted item back would let it be published twice.
    return { ok: false, reason: "This post is already live on the platform. Duplicate it to post again." };
  }
  if (target === "publishing" || target === "failed") {
    return { ok: false, reason: "That status is set automatically while publishing." };
  }
  if (target === "scheduled" && item.scheduledAt === undefined) {
    return { ok: false, reason: "Pick a publish time first (Studio → Schedule)." };
  }
  return { ok: true };
}
