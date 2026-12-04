import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { requireRole, roleOf } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { deleteSession } from "./lib/sessions";
import {
  MEMBER_NOT_FOUND_MESSAGE,
  canChangeRole,
  canRemoveMember,
  canTransferOwnership,
  type Decision,
} from "./lib/roles";
import { initials, userLabel } from "./users";

// Workspace members (admin+). Rules live in lib/roles.ts: only the owner
// changes or removes admins, nobody removes the owner, ownership moves only by
// transfer (owner-only; the old owner becomes an admin).

const ASSIGNABLE = v.union(v.literal("admin"), v.literal("editor"), v.literal("viewer"));

function check(decision: Decision): void {
  if (!decision.ok) throw new ConvexError(decision.reason);
}

/** Latest sign-in activity: newest refresh token (or session) across the user's sessions. */
async function lastActiveAt(ctx: QueryCtx, userId: Id<"users">): Promise<number | null> {
  const sessions = await ctx.db
    .query("authSessions")
    .withIndex("userId", (q) => q.eq("userId", userId))
    .take(20);
  let latest: number | null = null;
  for (const s of sessions) {
    const token = await ctx.db
      .query("authRefreshTokens")
      .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
      .order("desc")
      .first();
    const at = token?._creationTime ?? s._creationTime;
    if (latest === null || at > latest) latest = at;
  }
  return latest;
}

/** Everyone in the workspace, oldest first. Pending invites are in invites:list. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireRole(ctx, "admin");
    const users = await ctx.db.query("users").order("asc").take(500);
    return await Promise.all(
      users.map(async (u) => ({
        _id: u._id,
        name: u.name ?? null,
        email: u.email ?? null,
        initials: initials(userLabel(u)),
        role: await roleOf(ctx.db, u),
        joinedAt: u._creationTime,
        lastActiveAt: await lastActiveAt(ctx, u._id),
        isMe: u._id === me.userId,
      })),
    );
  },
});

async function loadTarget(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  if (!user) throw new ConvexError(MEMBER_NOT_FOUND_MESSAGE);
  return { user, role: await roleOf(ctx.db, user) };
}

/** Change a member's role (admin, editor or viewer). */
export const setRole = mutation({
  args: { userId: v.id("users"), role: ASSIGNABLE },
  handler: async (ctx, { userId, role }) => {
    const me = await requireRole(ctx, "admin");
    const target = await loadTarget(ctx, userId);
    check(canChangeRole({ actor: me.role, target: target.role, next: role, isSelf: userId === me.userId }));
    if (target.role === role) return;
    await ctx.db.patch(userId, { role });
    await writeAudit(ctx, me, {
      action: "member.roleChange",
      targetType: "user",
      targetId: userId,
      targetLabel: userLabel(target.user),
      changes: [{ field: "role", before: target.role, after: role }],
    });
  },
});

/** Delete a user with their sign-in accounts, sessions and per-user rows. */
async function deleteUserCascade(ctx: MutationCtx, userId: Id<"users">): Promise<void> {
  const sessions = await ctx.db
    .query("authSessions")
    .withIndex("userId", (q) => q.eq("userId", userId))
    .collect();
  for (const s of sessions) await deleteSession(ctx, s._id);
  const accounts = await ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
    .collect();
  for (const a of accounts) {
    const codes = await ctx.db
      .query("authVerificationCodes")
      .withIndex("accountId", (q) => q.eq("accountId", a._id))
      .collect();
    for (const c of codes) await ctx.db.delete(c._id);
    // @convex-dev/auth keys failed sign-in counters by account id.
    const limits = await ctx.db
      .query("authRateLimits")
      .withIndex("identifier", (q) => q.eq("identifier", a._id))
      .collect();
    for (const l of limits) await ctx.db.delete(l._id);
    await ctx.db.delete(a._id);
  }
  const limits = await ctx.db
    .query("rateLimits")
    .withIndex("by_user_bucket_ts", (q) => q.eq("userId", userId))
    .collect();
  for (const r of limits) await ctx.db.delete(r._id);
  const prefs = await ctx.db
    .query("notificationPrefs")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const p of prefs) await ctx.db.delete(p._id);
  // Google Photos: drop the sealed tokens now, revoke the grant at Google afterwards.
  const google = await ctx.db
    .query("googleConnections")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .take(10);
  for (const g of google) {
    await ctx.db.delete(g._id);
    await ctx.scheduler.runAfter(0, internal.googleConnections.revokeSealed, { sealedRefreshToken: g.refreshToken });
  }
  await ctx.db.delete(userId);
}

/** Remove a member from the workspace. They are signed out everywhere at once. */
export const remove = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const me = await requireRole(ctx, "admin");
    const target = await loadTarget(ctx, userId);
    check(canRemoveMember({ actor: me.role, target: target.role, isSelf: userId === me.userId }));
    await deleteUserCascade(ctx, userId);
    await writeAudit(ctx, me, {
      action: "member.remove",
      targetType: "user",
      targetId: userId,
      targetLabel: userLabel(target.user),
      summary: { key: "removedRole", params: { role: target.role } },
    });
  },
});

/** Make another member the owner. Owner-only; the old owner becomes an admin. */
export const transferOwnership = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const me = await requireRole(ctx, "owner");
    check(canTransferOwnership({ actor: me.role, isSelf: userId === me.userId }));
    const target = await loadTarget(ctx, userId);
    // Both roles are stored, so the pre-role "earliest user is owner" rule no
    // longer applies and there is exactly one owner.
    await ctx.db.patch(me.userId, { role: "admin" });
    await ctx.db.patch(userId, { role: "owner" });
    await writeAudit(ctx, me, {
      action: "ownership.transfer",
      targetType: "user",
      targetId: userId,
      targetLabel: userLabel(target.user),
      summary: { key: "nowAdmin", params: { name: userLabel(me.user) } },
      changes: [
        { field: "previousOwnerRole", before: "owner", after: "admin" },
        { field: "newOwnerRole", before: target.role, after: "owner" },
      ],
    });
  },
});
