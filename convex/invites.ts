import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole, requireRoleInAction } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { canInvite, type AssignableRole } from "./lib/roles";
import {
  ALREADY_MEMBER_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  INVITE_INVALID_MESSAGE,
  INVITE_TTL_MS,
  checkInviteForSignup,
  generateInviteCode,
  hashInviteCode,
  inviteStatus,
  isValidEmail,
  normalizeEmail,
} from "./lib/invites";
import { userLabel } from "./users";

// Member invites. An owner/admin creates one (role up to their own power, see
// lib/roles.ts canInvite) and gets a one-time code to share; the invitee signs
// up with it (convex/auth.ts) and gets that role. Codes expire after 7 days,
// can be revoked, and only their SHA-256 is stored.

const ASSIGNABLE = v.union(v.literal("admin"), v.literal("editor"), v.literal("viewer"));

type Created = { inviteId: Id<"invites">; code: string; email: string; role: AssignableRole; expiresAt: number };

/** Pending invites first, then recent history (newest first). Admin+. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const now = Date.now();
    const rows = await ctx.db.query("invites").withIndex("by_createdAt").order("desc").take(100);
    return await Promise.all(
      rows.map(async (r) => {
        const by = r.invitedBy ? await ctx.db.get(r.invitedBy) : null;
        return {
          _id: r._id,
          email: r.email,
          role: r.role,
          status: inviteStatus(r, now),
          createdAt: r.createdAt,
          expiresAt: r.expiresAt,
          acceptedAt: r.acceptedAt ?? null,
          revokedAt: r.revokedAt ?? null,
          invitedBy: by ? userLabel(by) : r.invitedBy ? "Removed member" : "System",
        };
      }),
    );
  },
});

/** Create an invite and return its code. The code is shown once and never stored. */
export const create = action({
  args: { email: v.string(), role: ASSIGNABLE },
  handler: async (ctx, { email, role }): Promise<Created> => {
    await requireRoleInAction(ctx, "admin"); // insert re-checks with the invite rules
    const code = generateInviteCode();
    const tokenHash = await hashInviteCode(code);
    const saved: { inviteId: Id<"invites">; email: string; expiresAt: number } = await ctx.runMutation(
      internal.invites.insert,
      { email, role, tokenHash, system: false },
    );
    return { ...saved, code, role };
  },
});

/**
 * Dev / CLI only (internal: not callable from the browser). Creates an invite
 * without a signed-in member, e.g.
 *   npx convex run invites:createInternal '{"email":"qa@example.com","role":"admin"}'
 */
export const createInternal = internalAction({
  args: { email: v.string(), role: ASSIGNABLE },
  handler: async (ctx, { email, role }): Promise<Created> => {
    const code = generateInviteCode();
    const tokenHash = await hashInviteCode(code);
    const saved: { inviteId: Id<"invites">; email: string; expiresAt: number } = await ctx.runMutation(
      internal.invites.insert,
      { email, role, tokenHash, system: true },
    );
    return { ...saved, code, role };
  },
});

/** Store an invite. `system: true` (CLI) skips the member check; it is never set by a client. */
export const insert = internalMutation({
  args: { email: v.string(), role: ASSIGNABLE, tokenHash: v.string(), system: v.boolean() },
  handler: async (ctx, { email: rawEmail, role, tokenHash, system }) => {
    const me = system ? null : await requireRole(ctx, "admin");
    if (me) {
      const decision = canInvite(me.role, role);
      if (!decision.ok) throw new ConvexError(decision.reason);
    }
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) throw new ConvexError(INVALID_EMAIL_MESSAGE);
    if (await isMemberEmail(ctx, rawEmail, email)) throw new ConvexError(ALREADY_MEMBER_MESSAGE);

    // One live invite per email: a new one replaces any still pending.
    const now = Date.now();
    const older = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", email))
      .collect();
    for (const o of older) {
      if (inviteStatus(o, now) === "pending") await ctx.db.patch(o._id, { revokedAt: now, revokedBy: me?.userId });
    }

    const expiresAt = now + INVITE_TTL_MS;
    const inviteId = await ctx.db.insert("invites", {
      email,
      role,
      tokenHash,
      invitedBy: me?.userId,
      createdAt: now,
      expiresAt,
    });
    await writeAudit(ctx, me, {
      action: "invite.create",
      targetType: "invite",
      targetId: inviteId,
      targetLabel: email,
      summary: { key: "invitedAs", params: { role } },
    });
    return { inviteId, email, expiresAt };
  },
});

async function isMemberEmail(ctx: MutationCtx, ...emails: string[]): Promise<boolean> {
  for (const email of new Set(emails.map((e) => e.trim()))) {
    const hit = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();
    if (hit) return true;
  }
  return false;
}

/** Revoke a pending invite. Admins can only revoke invites they could have created. */
export const revoke = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }) => {
    const me = await requireRole(ctx, "admin");
    const invite = await ctx.db.get(inviteId);
    if (!invite || inviteStatus(invite, Date.now()) !== "pending") throw new ConvexError(INVITE_INVALID_MESSAGE);
    const decision = canInvite(me.role, invite.role);
    if (!decision.ok) throw new ConvexError(decision.reason);
    await ctx.db.patch(inviteId, { revokedAt: Date.now(), revokedBy: me.userId });
    await writeAudit(ctx, me, {
      action: "invite.revoke",
      targetType: "invite",
      targetId: inviteId,
      targetLabel: invite.email,
      summary: { key: "revokedInvite", params: { role: invite.role } },
    });
  },
});

/**
 * Public by design: the signup form checks a code before showing the form and
 * pre-fills the email. Reveals nothing without a valid, pending code.
 */
export const lookup = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    if (!code.trim() || code.length > 200) return { valid: false as const };
    const invite = await findByCode(ctx, code);
    if (!invite || inviteStatus(invite, Date.now()) !== "pending") return { valid: false as const };
    return { valid: true as const, email: invite.email, role: invite.role, expiresAt: invite.expiresAt };
  },
});

/** The invite stored for `code` (by its hash), in any state. */
export async function findByCode(ctx: Pick<QueryCtx, "db">, code: string): Promise<Doc<"invites"> | null> {
  const tokenHash = await hashInviteCode(code);
  return await ctx.db
    .query("invites")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .first();
}

/**
 * Signup with an invite code (called from convex/auth.ts createOrUpdateUser,
 * inside the signup mutation): checks the code and email, creates the user
 * with the invited role and marks the invite used, all in one transaction.
 */
export async function acceptInviteOnSignup(
  ctx: MutationCtx,
  args: { code: string; email: string | undefined; name: string | undefined },
): Promise<Id<"users">> {
  const invite = await findByCode(ctx, args.code);
  const now = Date.now();
  const check = checkInviteForSignup(invite, args.email, now);
  if (!check.ok || !invite) throw new ConvexError(check.ok ? INVITE_INVALID_MESSAGE : check.reason);
  const userId = await ctx.db.insert("users", {
    email: args.email,
    name: args.name ?? args.email,
    role: invite.role,
  });
  await ctx.db.patch(invite._id, { acceptedAt: now, acceptedBy: userId });
  await writeAudit(ctx, { userId, role: invite.role }, {
    action: "invite.accept",
    targetType: "invite",
    targetId: invite._id,
    targetLabel: invite.email,
    summary: { key: "joinedAs", params: { role: invite.role } },
  });
  return userId;
}
