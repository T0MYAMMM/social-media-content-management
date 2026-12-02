import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { utcDay } from "./days";

// Daily AI usage counters (`aiUsage` table): one row per user, bucket and UTC
// day. Requests are counted when the rate limiter accepts one; tokens are
// added when the model reports them. Read by aiConfig.usage.

export type UsageDelta = { requests?: number; inputTokens?: number; outputTokens?: number };

/** Add `delta` to today's row for (user, bucket), creating it if needed. */
export async function bumpUsage(
  ctx: MutationCtx,
  userId: Id<"users">,
  bucket: string,
  delta: UsageDelta,
  now: number = Date.now(),
): Promise<void> {
  const day = utcDay(now);
  const row = await ctx.db
    .query("aiUsage")
    .withIndex("by_user_bucket_day", (q) => q.eq("userId", userId).eq("bucket", bucket).eq("day", day))
    .first();
  const next = {
    requests: (row?.requests ?? 0) + (delta.requests ?? 0),
    inputTokens: (row?.inputTokens ?? 0) + (delta.inputTokens ?? 0),
    outputTokens: (row?.outputTokens ?? 0) + (delta.outputTokens ?? 0),
  };
  if (row) await ctx.db.patch(row._id, next);
  else await ctx.db.insert("aiUsage", { day, userId, bucket, ...next });
}
