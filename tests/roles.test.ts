import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_MESSAGE,
  MEMBER_NOT_FOUND_MESSAGE,
  OWNER_REMOVE_MESSAGE,
  OWNER_ROLE_LOCKED_MESSAGE,
  ROLES,
  SELF_CHANGE_MESSAGE,
  canChangeRole,
  canInvite,
  canRemoveMember,
  canTransferOwnership,
  capabilitiesFor,
  hasRole,
  isRole,
  resolveRole,
  type Role,
} from "../convex/lib/roles";
import { en } from "../lib/i18n/en";
import { translateServerMessage } from "../lib/i18n/server-messages";

describe("hasRole", () => {
  it("orders owner > admin > editor > viewer", () => {
    expect(hasRole("owner", "admin")).toBe(true);
    expect(hasRole("admin", "editor")).toBe(true);
    expect(hasRole("editor", "viewer")).toBe(true);
    expect(hasRole("viewer", "editor")).toBe(false);
    expect(hasRole("editor", "admin")).toBe(false);
    expect(hasRole("admin", "owner")).toBe(false);
    for (const r of ROLES) expect(hasRole(r, r)).toBe(true);
  });
});

describe("resolveRole (back-compat for users without a stored role)", () => {
  it("makes the earliest user the owner", () => {
    expect(resolveRole({ storedRole: undefined, isFirstUser: true, storedOwnerExists: false })).toBe("owner");
  });

  it("makes everyone else an editor", () => {
    expect(resolveRole({ storedRole: undefined, isFirstUser: false, storedOwnerExists: false })).toBe("editor");
  });

  it("lets a stored role win", () => {
    expect(resolveRole({ storedRole: "viewer", isFirstUser: true, storedOwnerExists: false })).toBe("viewer");
    expect(resolveRole({ storedRole: "admin", isFirstUser: false, storedOwnerExists: true })).toBe("admin");
  });

  it("does not create a second owner once ownership was stored by a transfer", () => {
    expect(resolveRole({ storedRole: undefined, isFirstUser: true, storedOwnerExists: true })).toBe("editor");
  });

  it("ignores garbage in the stored field", () => {
    expect(isRole("superuser")).toBe(false);
    expect(resolveRole({ storedRole: "superuser", isFirstUser: false, storedOwnerExists: true })).toBe("editor");
  });
});

describe("canInvite", () => {
  const allowed = (actor: Role) => ROLES.filter((r) => canInvite(actor, r).ok);

  it("owner invites admins, editors and viewers", () => {
    expect(allowed("owner")).toEqual(["viewer", "editor", "admin"]);
  });

  it("admin invites editors and viewers only", () => {
    expect(allowed("admin")).toEqual(["viewer", "editor"]);
  });

  it("editors and viewers cannot invite", () => {
    expect(allowed("editor")).toEqual([]);
    expect(allowed("viewer")).toEqual([]);
  });
});

describe("canChangeRole", () => {
  const change = (actor: Role, target: Role, next: Role, isSelf = false) =>
    canChangeRole({ actor, target, next, isSelf });

  it("owner can promote and demote admins", () => {
    expect(change("owner", "editor", "admin").ok).toBe(true);
    expect(change("owner", "admin", "viewer").ok).toBe(true);
  });

  it("admin can move editors and viewers between editor and viewer", () => {
    expect(change("admin", "editor", "viewer").ok).toBe(true);
    expect(change("admin", "viewer", "editor").ok).toBe(true);
  });

  it("only the owner can change or make an admin", () => {
    expect(change("admin", "admin", "editor")).toEqual({ ok: false, reason: FORBIDDEN_MESSAGE });
    expect(change("admin", "editor", "admin")).toEqual({ ok: false, reason: FORBIDDEN_MESSAGE });
  });

  it("nobody changes the owner's role or hands out owner", () => {
    expect(change("admin", "owner", "editor")).toEqual({ ok: false, reason: OWNER_ROLE_LOCKED_MESSAGE });
    expect(change("owner", "admin", "owner")).toEqual({ ok: false, reason: OWNER_ROLE_LOCKED_MESSAGE });
  });

  it("nobody changes their own role", () => {
    expect(change("owner", "owner", "admin", true)).toEqual({ ok: false, reason: SELF_CHANGE_MESSAGE });
    expect(change("admin", "admin", "editor", true)).toEqual({ ok: false, reason: SELF_CHANGE_MESSAGE });
  });

  it("editors and viewers change nobody", () => {
    expect(change("editor", "viewer", "editor").ok).toBe(false);
    expect(change("viewer", "viewer", "viewer").ok).toBe(false);
  });
});

describe("canRemoveMember", () => {
  const remove = (actor: Role, target: Role, isSelf = false) => canRemoveMember({ actor, target, isSelf });

  it("nobody can remove the owner", () => {
    for (const actor of ROLES) expect(remove(actor, "owner")).toEqual({ ok: false, reason: OWNER_REMOVE_MESSAGE });
    expect(remove("owner", "owner", true)).toEqual({ ok: false, reason: OWNER_REMOVE_MESSAGE });
  });

  it("owner removes admins, editors and viewers", () => {
    expect(remove("owner", "admin").ok).toBe(true);
    expect(remove("owner", "editor").ok).toBe(true);
    expect(remove("owner", "viewer").ok).toBe(true);
  });

  it("admin removes editors and viewers but not admins", () => {
    expect(remove("admin", "editor").ok).toBe(true);
    expect(remove("admin", "viewer").ok).toBe(true);
    expect(remove("admin", "admin")).toEqual({ ok: false, reason: FORBIDDEN_MESSAGE });
  });

  it("members cannot remove themselves here", () => {
    expect(remove("admin", "admin", true)).toEqual({ ok: false, reason: SELF_CHANGE_MESSAGE });
  });

  it("editors and viewers remove nobody", () => {
    expect(remove("editor", "viewer").ok).toBe(false);
    expect(remove("viewer", "viewer").ok).toBe(false);
  });
});

describe("canTransferOwnership", () => {
  it("is owner-only and never to yourself", () => {
    expect(canTransferOwnership({ actor: "owner", isSelf: false }).ok).toBe(true);
    expect(canTransferOwnership({ actor: "owner", isSelf: true })).toEqual({ ok: false, reason: SELF_CHANGE_MESSAGE });
    expect(canTransferOwnership({ actor: "admin", isSelf: false })).toEqual({ ok: false, reason: FORBIDDEN_MESSAGE });
  });
});

describe("capabilitiesFor", () => {
  it("matches the role ladder", () => {
    expect(capabilitiesFor("viewer")).toMatchObject({ viewContent: true, editContent: false, manageMembers: false });
    expect(capabilitiesFor("editor")).toMatchObject({ editContent: true, manageWorkspace: false, inviteRoles: [] });
    expect(capabilitiesFor("admin")).toMatchObject({
      manageWorkspace: true,
      viewAuditLog: true,
      inviteRoles: ["editor", "viewer"],
      transferOwnership: false,
    });
    expect(capabilitiesFor("owner")).toMatchObject({
      inviteRoles: ["admin", "editor", "viewer"],
      transferOwnership: true,
      restoreBackup: true,
    });
  });
});

describe("role server messages are localised", () => {
  it("maps every role message to a dictionary entry", () => {
    expect(translateServerMessage(FORBIDDEN_MESSAGE, en)).toBe(en.server.forbidden);
    expect(translateServerMessage(OWNER_ROLE_LOCKED_MESSAGE, en)).toBe(en.server.ownerRoleLocked);
    expect(translateServerMessage(OWNER_REMOVE_MESSAGE, en)).toBe(en.server.ownerRemove);
    expect(translateServerMessage(SELF_CHANGE_MESSAGE, en)).toBe(en.server.selfChange);
    expect(translateServerMessage(MEMBER_NOT_FOUND_MESSAGE, en)).toBe(en.server.memberNotFound);
  });
});
