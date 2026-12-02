import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/** Delete one session and its refresh tokens (what @convex-dev/auth does on sign-out). */
export async function deleteSession(ctx: MutationCtx, sessionId: Id<"authSessions">): Promise<void> {
  const tokens = await ctx.db
    .query("authRefreshTokens")
    .withIndex("sessionId", (q) => q.eq("sessionId", sessionId))
    .collect();
  for (const t of tokens) await ctx.db.delete(t._id);
  await ctx.db.delete(sessionId);
}
