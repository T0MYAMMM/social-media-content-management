// Invite codes. Pure (no Convex imports; Web Crypto only) so validation and
// expiry are unit tested in tests/invites.test.ts. Only the SHA-256 of a code
// is stored; the code itself is shown once to the person who created it.

import { canInvite, type Role } from "./roles";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_BYTES = 24; // 192 bits -> 32 base64url characters

export const INVITE_INVALID_MESSAGE = "This invite is invalid or has expired.";
export const INVITE_EMAIL_MISMATCH_MESSAGE = "This invite is for a different email address.";
export const INVALID_EMAIL_MESSAGE = "Enter a valid email address.";
export const ALREADY_MEMBER_MESSAGE = "That email already belongs to a member.";
export const INVITE_REPLACE_FORBIDDEN_MESSAGE =
  "This email already has a pending invite you can't revoke. Ask an owner to revoke it first.";

export type InviteStatus = "pending" | "accepted" | "revoked" | "expired";

export type InviteState = {
  email: string;
  expiresAt: number;
  acceptedAt?: number;
  revokedAt?: number;
};

function base64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A fresh one-time invite code. Call from an action (real randomness). */
export function generateInviteCode(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(CODE_BYTES)));
}

/** Codes are pasted by people: ignore surrounding whitespace. */
export function normalizeCode(code: string): string {
  return code.trim();
}

/** Hex SHA-256 of a code; the only form that is stored or looked up. */
export async function hashInviteCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizeCode(code)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function inviteStatus(invite: InviteState, now: number): InviteStatus {
  if (invite.acceptedAt !== undefined) return "accepted";
  if (invite.revokedAt !== undefined) return "revoked";
  if (now >= invite.expiresAt) return "expired";
  return "pending";
}

/** May `email` sign up with this invite right now? Unknown, used, revoked and expired codes all read the same. */
export function checkInviteForSignup(
  invite: InviteState | null,
  email: string | undefined,
  now: number,
): { ok: true } | { ok: false; reason: string } {
  if (!invite || inviteStatus(invite, now) !== "pending") return { ok: false, reason: INVITE_INVALID_MESSAGE };
  if (!email || normalizeEmail(email) !== normalizeEmail(invite.email)) {
    return { ok: false, reason: INVITE_EMAIL_MISMATCH_MESSAGE };
  }
  return { ok: true };
}

/**
 * A new invite replaces the pending ones for the same email, but only those
 * the actor could revoke themselves (`actor` null = CLI, which may replace
 * any). If any pending invite is beyond the actor, nothing is replaced.
 */
export function planInviteReplacement<T extends InviteState & { role: Role }>(
  existing: T[],
  actor: Role | null,
  now: number,
): { ok: true; replace: T[] } | { ok: false; reason: string } {
  const pending = existing.filter((i) => inviteStatus(i, now) === "pending");
  if (actor && pending.some((i) => !canInvite(actor, i.role).ok)) {
    return { ok: false, reason: INVITE_REPLACE_FORBIDDEN_MESSAGE };
  }
  return { ok: true, replace: pending };
}
