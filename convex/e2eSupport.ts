import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { findUserByEmail } from "./lib/memberEmail";

// Test-only helper for the Playwright smoke flows (e2e/). Internal, so it is not
// callable from a browser; run it with `npx convex run e2eSupport:resetOnboarding`.
// It only ever touches accounts on the reserved `@cadence.local` QA domain.

const QA_DOMAIN = "@cadence.local";

/** Forget a QA account's onboarding row (welcome, checklist, tours, articles). Returns whether a row existed. */
export const resetOnboarding = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }): Promise<boolean> => {
    if (!email.trim().toLowerCase().endsWith(QA_DOMAIN)) throw new Error("Only QA accounts can be reset.");
    const user = await findUserByEmail(ctx.db, email);
    if (!user) return false;
    const row = await ctx.db
      .query("onboardingProgress")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();
    if (!row) return false;
    await ctx.db.delete(row._id);
    return true;
  },
});
