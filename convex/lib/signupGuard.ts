// Signup gate. Pure (no Convex imports) so the order of checks and the
// lockout are unit tested in tests/signup-guard.test.ts; convex/authGuard.ts
// runs it before the Password provider sees a signUp.
//
// Order matters: the gate (invite, setup key, or "first user") is decided
// before anything about the email, so someone without a key or invite gets
// the same answer for an existing and a new email. Only after the gate passes
// is an existing account refused, and it is refused before any password is
// checked (the library would otherwise verify the password there without its
// sign-in rate limit).

import { TOO_MANY_ATTEMPTS_MESSAGE } from "./account";
import { ALREADY_MEMBER_MESSAGE } from "./invites";

export const SETUP_KEY_WRONG_MESSAGE = "Setup key salah.";
export const SIGNUP_CLOSED_MESSAGE = "Pendaftaran admin sudah ditutup.";
export const TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE = TOO_MANY_ATTEMPTS_MESSAGE;

/** Wrong setup keys and invite codes, counted together for the whole site. */
export const SIGNUP_LOCK = { windowMs: 60 * 60 * 1000, maxFailures: 20 } as const;

export type AttemptWindow = { windowStart: number; failures: number };

/** The window that applies at `now` (a fresh one once the old one ended). */
function current(state: AttemptWindow | null, now: number): AttemptWindow {
  if (!state || now - state.windowStart >= SIGNUP_LOCK.windowMs) return { windowStart: now, failures: 0 };
  return state;
}

export function isSignupLocked(state: AttemptWindow | null, now: number): boolean {
  return current(state, now).failures >= SIGNUP_LOCK.maxFailures;
}

/** The counter after one more failed attempt. */
export function withFailure(state: AttemptWindow | null, now: number): AttemptWindow {
  const w = current(state, now);
  return { windowStart: w.windowStart, failures: w.failures + 1 };
}

/**
 * Compare two secrets without stopping at the first different character, so
 * the time taken does not tell how much of a guess was right. Length still
 * shows (as it does for any comparison of unequal-length strings).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export type GateInput = {
  locked: boolean;
  /** null when the signup has no invite code. */
  invite: null | { ok: true } | { ok: false; reason: string };
  keyConfigured: boolean;
  keyOk: boolean;
  hasUsers: boolean;
  emailTaken: boolean;
};

export type GateResult = { ok: true } | { ok: false; message: string; countsAsFailure: boolean };

/** May this signup go ahead? `countsAsFailure` marks a wrong key or invite. */
export function decideSignup(input: GateInput): GateResult {
  if (input.invite) {
    if (input.locked) return { ok: false, message: TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, countsAsFailure: false };
    if (!input.invite.ok) return { ok: false, message: input.invite.reason, countsAsFailure: true };
  } else if (input.keyConfigured) {
    if (input.locked) return { ok: false, message: TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, countsAsFailure: false };
    if (!input.keyOk) return { ok: false, message: SETUP_KEY_WRONG_MESSAGE, countsAsFailure: true };
  } else if (input.hasUsers) {
    return { ok: false, message: SIGNUP_CLOSED_MESSAGE, countsAsFailure: false };
  }
  if (input.emailTaken) return { ok: false, message: ALREADY_MEMBER_MESSAGE, countsAsFailure: false };
  return { ok: true };
}

/** The distinct spellings to look an email up by: as typed (trimmed) and lowercased. */
export function emailCandidates(email: string): string[] {
  const trimmed = email.trim();
  return [...new Set([trimmed.toLowerCase(), trimmed])].filter(Boolean);
}
