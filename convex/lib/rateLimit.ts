import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { bumpUsage } from "./aiUsage";

// Per-user rolling-window rate limit for the paid AI endpoints, backed by the
// `rateLimits` table (one row per accepted request). Each bucket has a short
// and a long window; a request is rejected if either window is full.

export type RateLimitBucket = "chat" | "generate" | "reindex";

type Window = { ms: number; max: number };

export const RATE_LIMITS: Record<RateLimitBucket, Window[]> = {
  chat: [
    { ms: 60_000, max: 12 },
    { ms: 3_600_000, max: 120 },
  ],
  generate: [
    { ms: 60_000, max: 3 },
    { ms: 3_600_000, max: 20 },
  ],
  reindex: [
    { ms: 60_000, max: 2 },
    { ms: 3_600_000, max: 10 },
  ],
};

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

/** Record one request for `userId` in `bucket`, or report how long to wait. */
export async function consumeRateLimit(
  ctx: MutationCtx,
  userId: Id<"users">,
  bucket: RateLimitBucket,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  const windows = RATE_LIMITS[bucket];
  const longest = Math.max(...windows.map((w) => w.ms));
  const rows = await ctx.db
    .query("rateLimits")
    .withIndex("by_user_bucket_ts", (q) =>
      q.eq("userId", userId).eq("bucket", bucket).gt("ts", now - longest),
    )
    .collect();

  for (const w of windows) {
    const inWindow = rows.filter((r) => r.ts > now - w.ms).sort((a, b) => a.ts - b.ts);
    if (inWindow.length >= w.max) {
      // The oldest request in a full window frees a slot when it ages out.
      const oldest = inWindow[inWindow.length - w.max];
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((oldest.ts + w.ms - now) / 1000)) };
    }
  }

  await ctx.db.insert("rateLimits", { userId, bucket, ts: now });
  await bumpUsage(ctx, userId, bucket, { requests: 1 }, now);

  // Opportunistic cleanup of rows older than the longest window.
  const stale = await ctx.db
    .query("rateLimits")
    .withIndex("by_user_bucket_ts", (q) =>
      q.eq("userId", userId).eq("bucket", bucket).lte("ts", now - longest),
    )
    .take(25);
  for (const row of stale) await ctx.db.delete(row._id);

  return { ok: true };
}

/** Friendly message for a rejected request. */
export function rateLimitNotice(retryAfterSec: number): string {
  const wait = retryAfterSec >= 90 ? `${Math.ceil(retryAfterSec / 60)} minutes` : `${retryAfterSec} seconds`;
  return `Too many AI requests. Please try again in about ${wait}.`;
}
