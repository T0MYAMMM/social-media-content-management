import { describe, expect, it } from "vitest";
import { RATE_LIMITS, WEBHOOK_EMIT_LIMITS, windowDecision } from "../convex/lib/rateLimit";

const NOW = 1_800_000_000_000;

describe("windowDecision", () => {
  const windows = [
    { ms: 60_000, max: 3 },
    { ms: 3_600_000, max: 5 },
  ];

  it("accepts while every window has room", () => {
    expect(windowDecision([], windows, NOW)).toEqual({ ok: true });
    expect(windowDecision([NOW - 1000, NOW - 2000], windows, NOW)).toEqual({ ok: true });
  });

  it("rejects a full short window until its oldest request ages out", () => {
    const ts = [NOW - 10_000, NOW - 5_000, NOW - 1_000];
    expect(windowDecision(ts, windows, NOW)).toEqual({ ok: false, retryAfterSec: 50 });
    expect(windowDecision(ts, windows, NOW + 50_001)).toEqual({ ok: true });
  });

  it("rejects a full long window even when the short one has room", () => {
    const ts = [1, 2, 3, 4, 5].map((m) => NOW - m * 600_000);
    expect(windowDecision(ts, windows, NOW)).toMatchObject({ ok: false });
  });

  it("ignores requests older than every window", () => {
    expect(windowDecision([NOW - 4_000_000, NOW - 5_000_000], windows, NOW)).toEqual({ ok: true });
  });
});

describe("limits", () => {
  it("keeps webhook limits out of the AI buckets shown in AI usage", () => {
    expect(Object.keys(RATE_LIMITS)).toEqual(["chat", "generate", "reindex"]);
    expect(WEBHOOK_EMIT_LIMITS.map((w) => w.ms)).toEqual([60_000, 3_600_000]);
  });
});
