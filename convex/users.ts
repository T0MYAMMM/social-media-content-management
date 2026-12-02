import { internalQuery, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { getMember, roleOf, type ActionMember } from "./lib/auth";
import { capabilitiesFor, hasRole } from "./lib/roles";

// Roles: owner > admin > editor > viewer (lib/roles.ts). Stored on the user
// row; accounts from before roles were stored resolve as before (earliest user
// = owner, everyone else = editor). Member management lives in members.ts.

export function initials(nameOrEmail: string): string {
  const base = nameOrEmail.split("@")[0].replace(/[._-]+/g, " ").trim();
  const parts = base.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

export const userLabel = (u: Pick<Doc<"users">, "name" | "email">): string => u.name || u.email || "Admin";

// The signed-in member (or null). Used by the dashboard shell / nav-user
// dropdown and to gate controls (`capabilities`).
export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const me = await getMember(ctx);
    if (!me) return null;
    return {
      _id: me.userId,
      name: me.user.name ?? null,
      email: me.user.email ?? null,
      role: me.role,
      initials: initials(userLabel(me.user)),
      capabilities: capabilitiesFor(me.role),
    };
  },
});

// Members with their role, for the Settings team table. Admin+; returns []
// for anyone else (signed out included) so the page never errors.
export const listAdmins = query({
  args: {},
  handler: async (ctx) => {
    const me = await getMember(ctx);
    if (!me || !hasRole(me.role, "admin")) return [];
    const users = await ctx.db.query("users").order("asc").take(500);
    return await Promise.all(
      users.map(async (u) => ({
        _id: u._id,
        name: u.name ?? null,
        email: u.email ?? null,
        role: await roleOf(ctx.db, u),
        initials: initials(userLabel(u)),
      })),
    );
  },
});

/** The caller's member context for actions (lib/auth.ts requireRoleInAction). */
export const authContext = internalQuery({
  args: {},
  handler: async (ctx): Promise<ActionMember | null> => {
    const me = await getMember(ctx);
    return me ? { userId: me.userId, sessionId: me.sessionId, role: me.role } : null;
  },
});
