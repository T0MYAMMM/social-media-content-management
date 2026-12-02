import { describe, expect, it } from "vitest";
import {
  SETUP_KEY_WRONG_MESSAGE,
  SIGNUP_CLOSED_MESSAGE,
  SIGNUP_LOCK,
  TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE,
  constantTimeEqual,
  decideSignup,
  emailCandidates,
  isSignupLocked,
  withFailure,
  type GateInput,
} from "../convex/lib/signupGuard";
import { ALREADY_MEMBER_MESSAGE, INVITE_INVALID_MESSAGE } from "../convex/lib/invites";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { translateServerMessage } from "../lib/i18n/server-messages";

const NOW = 1_800_000_000_000;
const gate = (over: Partial<GateInput> = {}): GateInput => ({
  locked: false,
  invite: null,
  keyConfigured: false,
  keyOk: false,
  hasUsers: true,
  emailTaken: false,
  ...over,
});

describe("decideSignup", () => {
  it("lets the first user claim the site", () => {
    expect(decideSignup(gate({ hasUsers: false }))).toEqual({ ok: true });
  });

  it("closes signup once someone owns the site and no key is set", () => {
    expect(decideSignup(gate())).toEqual({ ok: false, message: SIGNUP_CLOSED_MESSAGE, countsAsFailure: false });
  });

  it("answers the same for an existing and a new email without the key", () => {
    const taken = decideSignup(gate({ keyConfigured: true, emailTaken: true }));
    const fresh = decideSignup(gate({ keyConfigured: true, emailTaken: false }));
    expect(taken).toEqual(fresh);
    expect(taken).toEqual({ ok: false, message: SETUP_KEY_WRONG_MESSAGE, countsAsFailure: true });
    expect(decideSignup(gate({ emailTaken: true }))).toEqual(decideSignup(gate()));
  });

  it("refuses an existing account after the gate, without counting a failure", () => {
    expect(decideSignup(gate({ keyConfigured: true, keyOk: true, emailTaken: true }))).toEqual({
      ok: false,
      message: ALREADY_MEMBER_MESSAGE,
      countsAsFailure: false,
    });
    expect(decideSignup(gate({ invite: { ok: true }, emailTaken: true }))).toMatchObject({
      ok: false,
      message: ALREADY_MEMBER_MESSAGE,
    });
  });

  it("accepts a right key or a valid invite", () => {
    expect(decideSignup(gate({ keyConfigured: true, keyOk: true }))).toEqual({ ok: true });
    expect(decideSignup(gate({ invite: { ok: true } }))).toEqual({ ok: true });
  });

  it("counts a bad invite code as a failure", () => {
    expect(decideSignup(gate({ invite: { ok: false, reason: INVITE_INVALID_MESSAGE } }))).toEqual({
      ok: false,
      message: INVITE_INVALID_MESSAGE,
      countsAsFailure: true,
    });
  });

  it("refuses even the right key or invite while locked", () => {
    const locked = { ok: false, message: TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, countsAsFailure: false };
    expect(decideSignup(gate({ locked: true, keyConfigured: true, keyOk: true }))).toEqual(locked);
    expect(decideSignup(gate({ locked: true, invite: { ok: true } }))).toEqual(locked);
  });

  it("does not lock the first-owner claim when nothing secret is involved", () => {
    expect(decideSignup(gate({ locked: true, hasUsers: false }))).toEqual({ ok: true });
  });

  it("uses messages the login form translates", () => {
    for (const message of [SETUP_KEY_WRONG_MESSAGE, SIGNUP_CLOSED_MESSAGE, TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, ALREADY_MEMBER_MESSAGE]) {
      const shown = [translateServerMessage(message, en), translateServerMessage(message, id)];
      expect(shown.some((text) => text !== message)).toBe(true);
    }
  });
});

describe("signup lockout window", () => {
  it("locks after the maximum failures and reopens when the window ends", () => {
    let state = null as ReturnType<typeof withFailure> | null;
    for (let i = 0; i < SIGNUP_LOCK.maxFailures; i++) {
      expect(isSignupLocked(state, NOW + i)).toBe(false);
      state = withFailure(state, NOW + i);
    }
    expect(isSignupLocked(state, NOW + 100)).toBe(true);
    expect(isSignupLocked(state, NOW + SIGNUP_LOCK.windowMs)).toBe(false);
    expect(withFailure(state, NOW + SIGNUP_LOCK.windowMs)).toEqual({ windowStart: NOW + SIGNUP_LOCK.windowMs, failures: 1 });
  });
});

describe("constantTimeEqual", () => {
  it("matches only identical strings", () => {
    expect(constantTimeEqual("s3cret-key", "s3cret-key")).toBe(true);
    expect(constantTimeEqual("s3cret-key", "s3cret-kez")).toBe(false);
    expect(constantTimeEqual("s3cret-key", "s3cret-key!")).toBe(false);
    expect(constantTimeEqual("", "x")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(true);
    expect(constantTimeEqual("é", "e")).toBe(false);
  });
});

describe("emailCandidates", () => {
  it("tries lowercase first, then the typed spelling", () => {
    expect(emailCandidates("  Foo@Example.COM ")).toEqual(["foo@example.com", "Foo@Example.COM"]);
    expect(emailCandidates("a@b.co")).toEqual(["a@b.co"]);
    expect(emailCandidates("   ")).toEqual([]);
  });
});
