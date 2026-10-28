import { describe, expect, it } from "vitest";
import {
  BACKOFF_MS,
  MAX_ATTEMPTS,
  STALE_PUBLISHING_MS,
  canSetStageManually,
  claim,
  isDue,
  isStalePublishing,
  onFailed,
  onInterrupted,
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
