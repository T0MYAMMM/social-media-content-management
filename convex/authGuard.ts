import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { findByCode } from "./invites";
import { INVALID_EMAIL_MESSAGE, checkInviteForSignup, isValidEmail, normalizeEmail } from "./lib/invites";
import { findPasswordAccount, findUserByEmail } from "./lib/memberEmail";
import type { AuthorizeCtx, AuthorizeParams } from "./lib/authorizeGuard";
import { constantTimeEqual, decideSignup, isSignupLocked, withFailure } from "./lib/signupGuard";

// Checks that run before the Password provider handles a sign-in or signup
// (wired up in convex/auth.ts). They need the database, which the provider's
// `profile` hook does not have, so they run as internal functions called from
// the provider's `authorize` action.

const LOCK_SCOPE = "signup";
const MAX_CODE_LENGTH = 200;

type CheckResult = { ok: true } | { ok: false; message: string };

/**
 * Decide a signup before any account is created or password checked (see
 * lib/signupGuard.ts for the order). A wrong setup key or invite code counts
 * toward a site-wide lockout; the counter is written even though the signup
 * is refused, so this returns the refusal instead of throwing.
 */
export const checkSignUp = internalMutation({
  args: { email: v.string(), inviteCode: v.optional(v.string()), keyOk: v.boolean() },
  handler: async (ctx, { email, inviteCode, keyOk }): Promise<CheckResult> => {
    const now = Date.now();
    const counter = await ctx.db
      .query("signupAttempts")
      .withIndex("by_scope", (q) => q.eq("scope", LOCK_SCOPE))
      .first();
    const state = counter ? { windowStart: counter.windowStart, failures: counter.failures } : null;

    let invite: null | { ok: true } | { ok: false; reason: string } = null;
    if (inviteCode) {
      const found = inviteCode.length > MAX_CODE_LENGTH ? null : await findByCode(ctx, inviteCode);
      invite = checkInviteForSignup(found, email, now);
    }
    const user = await findUserByEmail(ctx.db, email);
    const account = user ? null : await findPasswordAccount(ctx.db, email);

    const decision = decideSignup({
      locked: isSignupLocked(state, now),
      invite,
      keyConfigured: !!process.env.ADMIN_SIGNUP_KEY,
      keyOk,
      hasUsers: (await ctx.db.query("users").first()) !== null,
      emailTaken: user !== null || account !== null,
    });
    if (decision.ok) return { ok: true };
    if (decision.countsAsFailure) {
      const next = withFailure(state, now);
      if (counter) await ctx.db.patch(counter._id, next);
      else await ctx.db.insert("signupAttempts", { scope: LOCK_SCOPE, ...next });
    }
    return { ok: false, message: decision.message };
  },
});

/** The stored account id to sign in with: older accounts may be mixed-case. */
export const signInAccountId = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }): Promise<string> => {
    const account = await findPasswordAccount(ctx.db, email);
    return account?.providerAccountId ?? normalizeEmail(email);
  },
});

/** Check and normalise the params of a sign-in or signup; throws a user-facing error to refuse. */
export async function guardAuthParams(params: AuthorizeParams, ctx: AuthorizeCtx): Promise<AuthorizeParams> {
  if (params.flow === "signUp") {
    const email = normalizeEmail(typeof params.email === "string" ? params.email : "");
    if (!isValidEmail(email)) throw new ConvexError(INVALID_EMAIL_MESSAGE);
    const inviteCode = typeof params.inviteCode === "string" ? params.inviteCode.trim() : "";
    const required = process.env.ADMIN_SIGNUP_KEY;
    const keyOk = !!required && typeof params.signupKey === "string" && constantTimeEqual(params.signupKey, required);
    const result: CheckResult = await ctx.runMutation(internal.authGuard.checkSignUp, {
      email,
      inviteCode: inviteCode || undefined,
      keyOk,
    });
    if (!result.ok) throw new ConvexError(result.message);
    return { ...params, email, inviteCode: inviteCode || undefined };
  }
  if (params.flow === "signIn" && typeof params.email === "string") {
    const email: string = await ctx.runQuery(internal.authGuard.signInAccountId, { email: params.email });
    return { ...params, email };
  }
  return params;
}
