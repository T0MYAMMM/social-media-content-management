// Pure status machine for the release pipeline. No Convex imports: the claim /
// success / failure transitions are plain functions over a small item shape so
// they can be unit tested and reused by the mutations in ../content.ts.
//
//   ideation|production ──schedule──▶ scheduled ──claim──▶ publishing ──┬─▶ published
//                                         ▲                              ├─▶ scheduled (retry, backoff)
//                                         └──────────retry───────────────┴─▶ failed
//
// `stage` is the single source of truth. "draft" == ideation | production.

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
};

export const MAX_ATTEMPTS = 3;
/** Wait after failed attempt n (1-based) before the next one. */
export const BACKOFF_MS = [5 * 60_000, 15 * 60_000] as const;
/** A "publishing" claim older than this is considered interrupted. */
export const STALE_PUBLISHING_MS = 15 * 60_000;

export const isDraft = (stage: ItemStage): boolean => stage === "ideation" || stage === "production";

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
 * Atomic claim: returns the patch that flips an item to `publishing`, or null
 * when it cannot be claimed. Callers run this inside ONE mutation, reading the
 * item and writing the patch, so two concurrent runs cannot both win.
 * `force` (publish-now / retry) skips the due-time check but not the stage check.
 */
export function claim(item: PublishableItem, now: number, force = false): PublishPatch | null {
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
  };
}

/** Failure transition. Retryable errors go back to `scheduled` with backoff until MAX_ATTEMPTS. */
export function onFailed(
  item: PublishableItem,
  now: number,
  error: { message: string; retryable: boolean },
): PublishPatch {
  const attempts = item.attempts ?? 1;
  const lastError = error.message.slice(0, 500);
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
    publishingStartedAt: undefined,
    nextAttemptAt: undefined,
  };
}

/** Patch for scheduling (or rescheduling) an item. Throws a user-facing message when not allowed. */
export function onScheduled(item: PublishableItem, scheduledAt: number): PublishPatch {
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
  };
}

/** Patch for pulling an item back out of the schedule. */
export function onUnscheduled(item: PublishableItem): PublishPatch {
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
  if (item.stage === "published" && item.externalId && target !== "published") {
    // Moving a really-posted item back would let it be published twice.
    return { ok: false, reason: "This post is already live on the platform — duplicate it to post again." };
  }
  if (target === "publishing" || target === "failed") {
    return { ok: false, reason: "That status is set automatically while publishing." };
  }
  if (target === "scheduled" && item.scheduledAt === undefined) {
    return { ok: false, reason: "Pick a publish time first (Studio → Schedule)." };
  }
  return { ok: true };
}
