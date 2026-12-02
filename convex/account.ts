import { ConvexError, v } from "convex/values";
import { action, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { invalidateSessions, modifyAccountCredentials, retrieveAccount } from "@convex-dev/auth/server";
import { getMember, requireRole, requireRoleInAction } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { deleteSession } from "./lib/sessions";
import {
  NAME_INVALID_MESSAGE,
  NO_PASSWORD_MESSAGE,
  PASSWORD_WRONG_MESSAGE,
  SESSION_CURRENT_MESSAGE,
  SESSION_NOT_FOUND_MESSAGE,
  SESSIONS_SCANNED,
  activeSessions,
  cleanDisplayName,
  newPasswordProblem,
  passwordCheckMessage,
} from "./lib/account";

// The signed-in member's own account: display name, password and sessions.
// Every member (viewer+) can manage their own account.

const PROVIDER = "password";

/** Change your display name. */
export const updateName = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const me = await requireRole(ctx, "viewer");
    const clean = cleanDisplayName(name);
    if (!clean) throw new ConvexError(NAME_INVALID_MESSAGE);
    await ctx.db.patch(me.userId, { name: clean });
    return { name: clean };
  },
});

/** The caller's password sign-in id (their email), for changePassword. */
export const passwordAccountId = internalQuery({
  args: {},
  handler: async (ctx): Promise<string | null> => {
    const me = await getMember(ctx);
    if (!me) return null;
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", me.userId).eq("provider", PROVIDER))
      .first();
    return account?.providerAccountId ?? null;
  },
});

/**
 * Change your password. The current password is verified first (failed tries
 * count toward the sign-in rate limit), then every other session is signed out.
 */
export const changePassword = action({
  args: { currentPassword: v.string(), newPassword: v.string() },
  handler: async (ctx, { currentPassword, newPassword }): Promise<{ ok: true; signedOutOthers: boolean }> => {
    const me = await requireRoleInAction(ctx, "viewer");
    const problem = newPasswordProblem(currentPassword, newPassword);
    if (problem) throw new ConvexError(problem);
    const accountId: string | null = await ctx.runQuery(internal.account.passwordAccountId, {});
    if (!accountId) throw new ConvexError(NO_PASSWORD_MESSAGE);

    try {
      const found = await retrieveAccount(ctx, { provider: PROVIDER, account: { id: accountId, secret: currentPassword } });
      if (found.user._id !== me.userId) throw new ConvexError(PASSWORD_WRONG_MESSAGE);
    } catch (e) {
      if (e instanceof ConvexError) throw e;
      throw new ConvexError(passwordCheckMessage(e));
    }

    await modifyAccountCredentials(ctx, { provider: PROVIDER, account: { id: accountId, secret: newPassword } });
    // Without a session id (should not happen) keep everyone signed in rather
    // than signing the caller out too.
    if (me.sessionId) await invalidateSessions(ctx, { userId: me.userId, except: [me.sessionId] });
    await ctx.runMutation(internal.audit.record, {
      actorId: me.userId,
      actorRole: me.role,
      action: "auth.passwordChange",
      targetType: "user",
      targetId: me.userId,
      summaryKey: me.sessionId ? "passwordOthers" : "password",
    });
    return { ok: true, signedOutOthers: !!me.sessionId };
  },
});

/** Your active sessions, newest first. `current` marks the one making this call. */
export const sessions = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireRole(ctx, "viewer");
    const now = Date.now();
    // Newest first, so a long history of old sessions never hides the recent ones.
    const rows = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", me.userId))
      .order("desc")
      .take(SESSIONS_SCANNED);
    const active = activeSessions(rows, now);
    const out = await Promise.all(
      active.map(async (s) => {
        const token = await ctx.db
          .query("authRefreshTokens")
          .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
          .order("desc")
          .first();
        return {
          _id: s._id,
          createdAt: s._creationTime,
          lastActiveAt: token?._creationTime ?? s._creationTime,
          expiresAt: s.expirationTime,
          current: s._id === me.sessionId,
        };
      }),
    );
    return out.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  },
});

/** Sign out one of your other sessions (use signOut for the current one). */
export const revokeSession = mutation({
  args: { sessionId: v.id("authSessions") },
  handler: async (ctx, { sessionId }) => {
    const me = await requireRole(ctx, "viewer");
    const session = await ctx.db.get(sessionId);
    if (!session || session.userId !== me.userId) throw new ConvexError(SESSION_NOT_FOUND_MESSAGE);
    if (sessionId === me.sessionId) throw new ConvexError(SESSION_CURRENT_MESSAGE);
    await deleteSession(ctx, sessionId);
    await writeAudit(ctx, me, {
      action: "auth.sessionRevoke",
      targetType: "session",
      targetId: sessionId,
      summary: { key: "signedOutOne", params: {} },
    });
  },
});

/** Sign out every session except the current one. */
export const revokeOtherSessions = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await requireRole(ctx, "viewer");
    if (!me.sessionId) return { revoked: 0 }; // never sign out the caller by accident
    const rows = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", me.userId))
      .collect();
    const others = rows.filter((s) => s._id !== me.sessionId);
    for (const s of others) await deleteSession(ctx, s._id);
    if (others.length > 0) {
      await writeAudit(ctx, me, {
        action: "auth.sessionRevoke",
        targetType: "session",
        summary: { key: "signedOutOthers", params: { count: others.length } },
      });
    }
    return { revoked: others.length };
  },
});
