import { ConvexError } from "convex/values";
import type { Auth } from "convex/server";
import { getAuthSessionId, getAuthUserId } from "@convex-dev/auth/server";
import type { ActionCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { FORBIDDEN_MESSAGE, hasRole, resolveRole, type Role } from "./roles";

// Every public query/mutation/action states its minimum role:
//   queries/mutations: `const me = await requireRole(ctx, "editor")`
//   actions:           `const me = await requireRoleInAction(ctx, "editor")`
// Signed out, removed or revoked-session callers get NOT_ADMIN_MESSAGE; signed-in
// members below the minimum get FORBIDDEN_MESSAGE. The exceptions (public by
// design) are listed under "Access rule" in docs/README.md.
export const NOT_ADMIN_MESSAGE = "Harus login sebagai admin.";

export type Member = {
  userId: Id<"users">;
  sessionId: Id<"authSessions"> | null;
  role: Role;
  user: Doc<"users">;
};

/** The effective role of `user` (stored, or derived for pre-role accounts). */
export async function roleOf(db: QueryCtx["db"], user: Doc<"users">): Promise<Role> {
  if (user.role) return user.role;
  const first = await db.query("users").order("asc").first();
  const storedOwner = await db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "owner"))
    .first();
  return resolveRole({
    storedRole: user.role,
    isFirstUser: first?._id === user._id,
    storedOwnerExists: storedOwner !== null,
  });
}

/**
 * The signed-in member, or null when signed out, removed, or when the session
 * was revoked (a revoked session's JWT stays valid until it expires, so the
 * session row is checked too).
 */
export async function getMember(ctx: Pick<QueryCtx, "auth" | "db">): Promise<Member | null> {
  const rawUserId = await getAuthUserId(ctx);
  if (!rawUserId) return null;
  const userId = ctx.db.normalizeId("users", rawUserId);
  const rawSessionId = await getAuthSessionId(ctx);
  const sessionId = rawSessionId ? ctx.db.normalizeId("authSessions", rawSessionId) : null;
  if (!userId || (rawSessionId && !sessionId)) return null;
  if (sessionId && !(await ctx.db.get(sessionId))) return null;
  const user = await ctx.db.get(userId);
  if (!user) return null;
  return { userId, sessionId, role: await roleOf(ctx.db, user), user };
}

/** Throw unless the caller is a member with at least `min`; returns the member. */
export async function requireRole(ctx: Pick<QueryCtx, "auth" | "db">, min: Role): Promise<Member> {
  const me = await getMember(ctx);
  if (!me) throw new ConvexError(NOT_ADMIN_MESSAGE);
  if (!hasRole(me.role, min)) throw new ConvexError(FORBIDDEN_MESSAGE);
  return me;
}

export type ActionMember = { userId: Id<"users">; sessionId: Id<"authSessions"> | null; role: Role };

/** `requireRole` for actions (no db): resolves the member through an internal query. */
export async function requireRoleInAction(ctx: ActionCtx, min: Role): Promise<ActionMember> {
  const me: ActionMember | null = await ctx.runQuery(internal.users.authContext, {});
  if (!me) throw new ConvexError(NOT_ADMIN_MESSAGE);
  if (!hasRole(me.role, min)) throw new ConvexError(FORBIDDEN_MESSAGE);
  return me;
}

/**
 * @deprecated Use `requireRole` / `requireRoleInAction`, which state a minimum
 * role. Kept for template code: it only checks that someone is signed in.
 */
export async function requireAdmin(ctx: { auth: Auth }) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError(NOT_ADMIN_MESSAGE);
  return userId;
}
