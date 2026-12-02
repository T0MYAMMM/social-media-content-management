import { describe, expect, it } from "vitest";
import {
  ALREADY_MEMBER_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  INVITE_EMAIL_MISMATCH_MESSAGE,
  INVITE_INVALID_MESSAGE,
  INVITE_REPLACE_FORBIDDEN_MESSAGE,
  INVITE_TTL_MS,
  checkInviteForSignup,
  planInviteReplacement,
  generateInviteCode,
  hashInviteCode,
  inviteStatus,
  isValidEmail,
  normalizeEmail,
  type InviteState,
} from "../convex/lib/invites";
import { en } from "../lib/i18n/en";
import { translateServerMessage } from "../lib/i18n/server-messages";

const NOW = 1_800_000_000_000;
const invite = (over: Partial<InviteState> = {}): InviteState => ({
  email: "new@example.com",
  expiresAt: NOW + INVITE_TTL_MS,
  ...over,
});

describe("invite codes", () => {
  it("are long, URL-safe and unique", () => {
    const codes = new Set(Array.from({ length: 200 }, generateInviteCode));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("are stored as a SHA-256 hex digest, never as the code", async () => {
    const code = generateInviteCode();
    const hash = await hashInviteCode(code);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(code);
    expect(await hashInviteCode(code)).toBe(hash);
    expect(await hashInviteCode(generateInviteCode())).not.toBe(hash);
  });

  it("hash the same with surrounding whitespace (pasted codes)", async () => {
    expect(await hashInviteCode("  abc \n")).toBe(await hashInviteCode("abc"));
  });

  it("match a known SHA-256 vector", async () => {
    expect(await hashInviteCode("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("inviteStatus", () => {
  it("is pending until it expires after 7 days", () => {
    expect(INVITE_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(inviteStatus(invite(), NOW)).toBe("pending");
    expect(inviteStatus(invite(), NOW + INVITE_TTL_MS - 1)).toBe("pending");
    expect(inviteStatus(invite(), NOW + INVITE_TTL_MS)).toBe("expired");
  });

  it("reports accepted and revoked before expiry", () => {
    expect(inviteStatus(invite({ acceptedAt: NOW }), NOW + INVITE_TTL_MS * 2)).toBe("accepted");
    expect(inviteStatus(invite({ revokedAt: NOW }), NOW)).toBe("revoked");
  });
});

describe("checkInviteForSignup", () => {
  it("accepts a pending invite for the invited email, ignoring case and spaces", () => {
    expect(checkInviteForSignup(invite(), "new@example.com", NOW)).toEqual({ ok: true });
    expect(checkInviteForSignup(invite(), "  New@Example.COM ", NOW)).toEqual({ ok: true });
  });

  it("rejects unknown, used, revoked and expired codes the same way", () => {
    const bad = { ok: false, reason: INVITE_INVALID_MESSAGE };
    expect(checkInviteForSignup(null, "new@example.com", NOW)).toEqual(bad);
    expect(checkInviteForSignup(invite({ acceptedAt: NOW - 1 }), "new@example.com", NOW)).toEqual(bad);
    expect(checkInviteForSignup(invite({ revokedAt: NOW - 1 }), "new@example.com", NOW)).toEqual(bad);
    expect(checkInviteForSignup(invite({ expiresAt: NOW }), "new@example.com", NOW)).toEqual(bad);
  });

  it("rejects a different email", () => {
    expect(checkInviteForSignup(invite(), "someone@example.com", NOW)).toEqual({
      ok: false,
      reason: INVITE_EMAIL_MISMATCH_MESSAGE,
    });
    expect(checkInviteForSignup(invite(), undefined, NOW).ok).toBe(false);
  });
});

describe("emails", () => {
  it("normalise and validate", () => {
    expect(normalizeEmail("  A.B@Example.com ")).toBe("a.b@example.com");
    expect(isValidEmail("a.b@example.com")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("a b@example.com")).toBe(false);
  });
});

describe("invite server messages are localised", () => {
  it("maps each to a dictionary entry", () => {
    expect(translateServerMessage(INVITE_INVALID_MESSAGE, en)).toBe(en.server.inviteInvalid);
    expect(translateServerMessage(INVITE_EMAIL_MISMATCH_MESSAGE, en)).toBe(en.server.inviteEmailMismatch);
    expect(translateServerMessage(INVALID_EMAIL_MESSAGE, en)).toBe(en.server.invalidEmail);
    expect(translateServerMessage(ALREADY_MEMBER_MESSAGE, en)).toBe(en.server.alreadyMember);
  });
});

describe("planInviteReplacement", () => {
  const pending = (role: "admin" | "editor" | "viewer", over: Partial<InviteState> = {}) => ({ ...invite(over), role });

  it("replaces the pending invites the actor could revoke", () => {
    const old = [pending("editor"), pending("viewer"), pending("admin", { revokedAt: NOW - 1 })];
    expect(planInviteReplacement(old, "admin", NOW)).toEqual({ ok: true, replace: old.slice(0, 2) });
  });

  it("refuses when a pending invite is beyond the actor, and replaces nothing", () => {
    const old = [pending("editor"), pending("admin")];
    expect(planInviteReplacement(old, "admin", NOW)).toEqual({ ok: false, reason: INVITE_REPLACE_FORBIDDEN_MESSAGE });
    expect(planInviteReplacement(old, "owner", NOW)).toEqual({ ok: true, replace: old });
  });

  it("ignores expired invites and lets the CLI replace anything", () => {
    expect(planInviteReplacement([pending("admin", { expiresAt: NOW })], "admin", NOW)).toEqual({ ok: true, replace: [] });
    const old = [pending("admin")];
    expect(planInviteReplacement(old, null, NOW)).toEqual({ ok: true, replace: old });
  });
});
