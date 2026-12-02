import { describe, expect, it } from "vitest";
import {
  NEW_ITEM_STAGE_MESSAGE,
  newItemStageProblem,
  AMBIGUOUS_CONFIRM_NOTICE,
  AMBIGUOUS_LOCKED_REASON,
  BACKOFF_MS,
  MAX_ATTEMPTS,
  STALE_PUBLISHING_MS,
  canSetStageManually,
  claim,
  isDue,
  isStalePublishing,
  needsAmbiguousConfirm,
  onFailed,
  onInterrupted,
  onPostedNotRecorded,
  onPublished,
  onScheduled,
  onUnscheduled,
  type PublishableItem,
} from "../convex/lib/publishState";

const NOW = 1_000_000_000;
const sched = (over: Partial<PublishableItem> = {}): PublishableItem => ({
  stage: "scheduled",
  scheduledAt: NOW - 1000,
  ...over,
});

describe("isDue", () => {
  it("is due only when scheduled, time reached and backoff elapsed", () => {
    expect(isDue(sched(), NOW)).toBe(true);
    expect(isDue(sched({ scheduledAt: NOW + 1 }), NOW)).toBe(false);
    expect(isDue(sched({ scheduledAt: undefined }), NOW)).toBe(false);
    expect(isDue(sched({ nextAttemptAt: NOW + 1 }), NOW)).toBe(false);
    expect(isDue(sched({ nextAttemptAt: NOW }), NOW)).toBe(true);
    expect(isDue({ stage: "production", scheduledAt: NOW - 1 }, NOW)).toBe(false);
    expect(isDue({ stage: "publishing", scheduledAt: NOW - 1 }, NOW)).toBe(false);
  });
});

describe("claim (atomic double-run protection)", () => {
  it("flips scheduled -> publishing and counts the attempt", () => {
    const patch = claim(sched({ attempts: 1 }), NOW);
    expect(patch).toMatchObject({ stage: "publishing", attempts: 2, publishingStartedAt: NOW });
  });

  it("a second runner applying the same logic to the updated row gets null", () => {
    let row = sched();
    const first = claim(row, NOW);
    expect(first).not.toBeNull();
    row = { ...row, ...first! } as PublishableItem; // what the mutation writes
    expect(row.stage).toBe("publishing");
    expect(claim(row, NOW)).toBeNull();
    expect(claim(row, NOW, true)).toBeNull(); // even "publish now" cannot steal a claim
  });

  it("cron claims ignore items that are not due; force skips only the time check", () => {
    expect(claim(sched({ scheduledAt: NOW + 5000 }), NOW)).toBeNull();
    expect(claim(sched({ scheduledAt: NOW + 5000 }), NOW, true)).toMatchObject({ stage: "publishing", scheduledAt: NOW });
    expect(claim({ stage: "production" }, NOW, true)).toMatchObject({ stage: "publishing", attempts: 1 });
    expect(claim({ stage: "published" }, NOW, true)).toBeNull();
  });

  it("retrying a failed item restarts attempts at 1", () => {
    expect(claim({ stage: "failed", scheduledAt: NOW - 9, attempts: 3 }, NOW, true)).toMatchObject({
      stage: "publishing",
      attempts: 1,
    });
  });
});

describe("outcomes", () => {
  it("published records result and clears error state", () => {
    expect(onPublished(NOW, { externalId: "M1", permalink: "https://p" })).toMatchObject({
      stage: "published",
      publishedAt: NOW,
      externalId: "M1",
      permalink: "https://p",
      lastError: undefined,
    });
  });

  it("retryable failure goes back to scheduled with growing backoff until the cap", () => {
    const a1 = onFailed({ stage: "publishing", attempts: 1 }, NOW, { message: "rate", retryable: true });
    expect(a1).toMatchObject({ stage: "scheduled", nextAttemptAt: NOW + BACKOFF_MS[0], lastError: "rate" });
    const a2 = onFailed({ stage: "publishing", attempts: 2 }, NOW, { message: "rate", retryable: true });
    expect(a2).toMatchObject({ stage: "scheduled", nextAttemptAt: NOW + BACKOFF_MS[1] });
    const last = onFailed({ stage: "publishing", attempts: MAX_ATTEMPTS }, NOW, { message: "rate", retryable: true });
    expect(last).toMatchObject({ stage: "failed", lastError: "rate" });
  });

  it("non-retryable failure fails immediately", () => {
    expect(onFailed({ stage: "publishing", attempts: 1 }, NOW, { message: "bad token", retryable: false })).toMatchObject({
      stage: "failed",
      lastError: "bad token",
    });
  });

  it("a full lifecycle: 3 retryable failures end in failed after exactly 3 attempts", () => {
    let row: PublishableItem & { lastError?: string } = sched();
    let t = NOW;
    let attempts = 0;
    for (let guard = 0; guard < 10; guard++) {
      const c = claim(row, t);
      if (!c) break;
      row = { ...row, ...c } as typeof row;
      attempts++;
      row = { ...row, ...onFailed(row, t, { message: "429", retryable: true }) } as typeof row;
      t += 60 * 60_000; // let backoff elapse
    }
    expect(attempts).toBe(MAX_ATTEMPTS);
    expect(row.stage).toBe("failed");
  });

  it("interrupted claims become failed (never auto-retried)", () => {
    expect(onInterrupted()).toMatchObject({ stage: "failed" });
    expect(onInterrupted().lastError).toMatch(/interrupted/i);
  });

  it("detects stale publishing claims", () => {
    expect(isStalePublishing({ stage: "publishing", publishingStartedAt: NOW - STALE_PUBLISHING_MS - 1 }, NOW)).toBe(true);
    expect(isStalePublishing({ stage: "publishing", publishingStartedAt: NOW - 1000 }, NOW)).toBe(false);
    expect(isStalePublishing({ stage: "scheduled" }, NOW)).toBe(false);
  });
});

describe("scheduling transitions", () => {
  it("drafts, scheduled and failed items can be (re)scheduled; publishing/published cannot", () => {
    for (const stage of ["ideation", "production", "scheduled", "failed"] as const) {
      expect(onScheduled({ stage }, NOW + 1)).toMatchObject({ stage: "scheduled", scheduledAt: NOW + 1, attempts: 0 });
    }
    expect(() => onScheduled({ stage: "publishing" }, NOW)).toThrow(/publishing/);
    expect(() => onScheduled({ stage: "published" }, NOW)).toThrow(/published/);
  });

  it("unschedule only from scheduled/failed", () => {
    expect(onUnscheduled({ stage: "scheduled" })).toMatchObject({ stage: "production" });
    expect(() => onUnscheduled({ stage: "production" })).toThrow();
  });

  it("manual stage moves cannot touch machine-owned states", () => {
    expect(canSetStageManually({ stage: "publishing" }, "production").ok).toBe(false);
    expect(canSetStageManually({ stage: "production" }, "failed").ok).toBe(false);
    expect(canSetStageManually({ stage: "production" }, "publishing").ok).toBe(false);
    expect(canSetStageManually({ stage: "production" }, "scheduled").ok).toBe(false); // no time yet
    expect(canSetStageManually({ stage: "production", scheduledAt: NOW }, "scheduled").ok).toBe(true);
    expect(canSetStageManually({ stage: "scheduled" }, "production").ok).toBe(true);
    // a post that is really live must not be re-queued (would double-post)
    expect(canSetStageManually({ stage: "published", externalId: "M1", scheduledAt: NOW }, "scheduled").ok).toBe(false);
    expect(canSetStageManually({ stage: "published", scheduledAt: NOW }, "production").ok).toBe(true);
  });
});

describe("ambiguous failures (may already be live)", () => {
  const ambiguous = (over: Partial<PublishableItem> = {}): PublishableItem => ({
    stage: "failed",
    scheduledAt: NOW - 1000,
    attempts: 1,
    failureAmbiguous: true,
    ...over,
  });

  it("ambiguous outcomes set the flag and are never retried", () => {
    const err = onFailed({ stage: "publishing", attempts: 1 }, NOW, { message: "net", retryable: true, ambiguous: true });
    expect(err).toMatchObject({ stage: "failed", failureAmbiguous: true, lastError: "net", nextAttemptAt: undefined });
    expect(onInterrupted()).toMatchObject({ stage: "failed", failureAmbiguous: true });
    // an ordinary failure does not set it
    expect(onFailed({ stage: "publishing", attempts: 1 }, NOW, { message: "bad", retryable: false }).failureAmbiguous).toBeUndefined();
  });

  it("posted-but-not-recorded keeps the post id and permalink and says so plainly", () => {
    const patch = onPostedNotRecorded("threads", { externalId: "T9", permalink: "https://t/9" });
    expect(patch).toMatchObject({ stage: "failed", failureAmbiguous: true, externalId: "T9", permalink: "https://t/9" });
    expect(patch.lastError).toBe("Posted on Threads but Cadence could not record it. Check the account before retrying.");
  });

  it("the cron never picks an ambiguous item up, whatever its stage", () => {
    expect(isDue(sched({ failureAmbiguous: true }), NOW)).toBe(false);
    expect(claim(sched({ failureAmbiguous: true }), NOW)).toBeNull();
    expect(claim(ambiguous(), NOW)).toBeNull();
    expect(claim(ambiguous(), NOW, false, true)).toBeNull(); // confirm only applies to publish-now
  });

  it("Retry (publish now) needs an explicit confirm", () => {
    expect(needsAmbiguousConfirm(ambiguous(), true, false)).toBe(true);
    expect(claim(ambiguous(), NOW, true)).toBeNull();
    expect(needsAmbiguousConfirm(ambiguous(), true, true)).toBe(false);
    expect(needsAmbiguousConfirm({ stage: "failed" }, true, false)).toBe(false); // ordinary failure: no confirm
  });

  it("a confirmed re-claim clears the flag; success clears it too", () => {
    const patch = claim(ambiguous(), NOW, true, true);
    expect(patch).toMatchObject({ stage: "publishing", attempts: 1 });
    expect(patch).toHaveProperty("failureAmbiguous", undefined);
    expect(onPublished(NOW, { externalId: "M1" })).toHaveProperty("failureAmbiguous", undefined);
  });

  it("rescheduling needs confirm (which clears the flag)", () => {
    expect(() => onScheduled(ambiguous(), NOW + 1)).toThrow(AMBIGUOUS_CONFIRM_NOTICE);
    const patch = onScheduled(ambiguous(), NOW + 1, true);
    expect(patch).toMatchObject({ stage: "scheduled", scheduledAt: NOW + 1 });
    expect(patch).toHaveProperty("failureAmbiguous", undefined);
  });

  it("manual moves cannot re-queue or hide it; marking it published is allowed", () => {
    expect(() => onUnscheduled(ambiguous())).toThrow(AMBIGUOUS_LOCKED_REASON);
    expect(canSetStageManually(ambiguous(), "scheduled")).toEqual({ ok: false, reason: AMBIGUOUS_LOCKED_REASON });
    expect(canSetStageManually(ambiguous(), "production").ok).toBe(false);
    expect(canSetStageManually(ambiguous(), "published").ok).toBe(true);
  });
});

describe("newItemStageProblem", () => {
  it("lets new items start only as drafts", () => {
    expect(newItemStageProblem("ideation")).toBeNull();
    expect(newItemStageProblem("production")).toBeNull();
    for (const stage of ["scheduled", "published", "publishing", "failed"] as const) {
      expect(newItemStageProblem(stage)).toBe(NEW_ITEM_STAGE_MESSAGE);
    }
  });
});
