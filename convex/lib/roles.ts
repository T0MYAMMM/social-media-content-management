// Workspace roles: owner > admin > editor > viewer. Pure helpers (no Convex
// imports) so the permission rules are unit tested in tests/roles.test.ts.
// Convex functions call them through lib/auth.ts (requireRole) and members.ts.

export const ROLES = ["viewer", "editor", "admin", "owner"] as const;
export type Role = (typeof ROLES)[number];
/** Roles that can be handed out by an invite or a role change (never owner). */
export type AssignableRole = Exclude<Role, "owner">;

const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };

// Server messages. Their wording is mapped to dictionary keys in
// lib/i18n/server-messages.ts, so change both together.
export const FORBIDDEN_MESSAGE = "Your role does not allow this.";
export const OWNER_ROLE_LOCKED_MESSAGE = "The owner's role cannot be changed. Transfer ownership instead.";
export const OWNER_REMOVE_MESSAGE = "The owner cannot be removed.";
export const SELF_CHANGE_MESSAGE = "You cannot change your own role or remove yourself.";
export const MEMBER_NOT_FOUND_MESSAGE = "Member not found.";

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** True when `role` is at least `min` (owner > admin > editor > viewer). */
export function hasRole(role: Role, min: Role): boolean {
  return RANK[role] >= RANK[min];
}

/**
 * The effective role of a user. A stored role always wins. Users created before
 * roles were stored have none: the earliest user is the owner (as long as no
 * one holds a stored owner role, which only a transfer writes) and everyone
 * else is an editor, exactly as before.
 */
export function resolveRole(input: {
  storedRole: unknown;
  isFirstUser: boolean;
  storedOwnerExists: boolean;
}): Role {
  if (isRole(input.storedRole)) return input.storedRole;
  if (input.isFirstUser && !input.storedOwnerExists) return "owner";
  return "editor";
}

export type Decision = { ok: true } | { ok: false; reason: string };
const allow: Decision = { ok: true };
const deny = (reason: string): Decision => ({ ok: false, reason });

/**
 * Highest role `actor` may hand out (invite or role change): the owner can
 * make admins, admins can make editors and viewers, nobody else assigns roles.
 */
export function maxAssignableRole(actor: Role): AssignableRole | null {
  if (actor === "owner") return "admin";
  if (actor === "admin") return "editor";
  return null;
}

/** May `actor` invite someone as `role`? */
export function canInvite(actor: Role, role: Role): Decision {
  const max = maxAssignableRole(actor);
  if (!max || role === "owner" || !hasRole(max, role)) return deny(FORBIDDEN_MESSAGE);
  return allow;
}

/** May `actor` manage (change or remove) a member whose current role is `target`? */
function canManage(actor: Role, target: Role): boolean {
  if (actor === "owner") return target !== "owner";
  if (actor === "admin") return target === "editor" || target === "viewer";
  return false;
}

/** May `actor` change `target`'s role to `next`? Ownership moves only by transfer. */
export function canChangeRole(args: { actor: Role; target: Role; next: Role; isSelf: boolean }): Decision {
  const { actor, target, next, isSelf } = args;
  if (isSelf) return deny(SELF_CHANGE_MESSAGE);
  if (target === "owner" || next === "owner") return deny(OWNER_ROLE_LOCKED_MESSAGE);
  if (!canManage(actor, target)) return deny(FORBIDDEN_MESSAGE);
  return canInvite(actor, next);
}

/** May `actor` remove a member whose role is `target`? Nobody removes the owner. */
export function canRemoveMember(args: { actor: Role; target: Role; isSelf: boolean }): Decision {
  const { actor, target, isSelf } = args;
  if (target === "owner") return deny(OWNER_REMOVE_MESSAGE);
  if (isSelf) return deny(SELF_CHANGE_MESSAGE);
  if (!canManage(actor, target)) return deny(FORBIDDEN_MESSAGE);
  return allow;
}

/** Only the owner transfers ownership, and only to another member. */
export function canTransferOwnership(args: { actor: Role; isSelf: boolean }): Decision {
  if (args.actor !== "owner") return deny(FORBIDDEN_MESSAGE);
  if (args.isSelf) return deny(SELF_CHANGE_MESSAGE);
  return allow;
}

/** What the signed-in user may do; the UI uses it to show or hide controls. */
export function capabilitiesFor(role: Role) {
  return {
    viewContent: hasRole(role, "viewer"),
    editContent: hasRole(role, "editor"),
    manageWorkspace: hasRole(role, "admin"),
    manageMembers: hasRole(role, "admin"),
    viewAuditLog: hasRole(role, "admin"),
    inviteRoles: (["admin", "editor", "viewer"] as const).filter((r) => canInvite(role, r).ok),
    transferOwnership: role === "owner",
    restoreBackup: role === "owner",
  };
}

export type Capabilities = ReturnType<typeof capabilitiesFor>;
