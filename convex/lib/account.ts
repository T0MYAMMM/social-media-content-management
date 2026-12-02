// Own-account settings: display name and password rules. Pure (no Convex
// imports), tested in tests/account.test.ts. The functions live in account.ts.

export const PASSWORD_MIN = 8; // same floor as the @convex-dev/auth Password provider
export const PASSWORD_MAX = 128;
export const NAME_MAX = 80;

export const PASSWORD_WRONG_MESSAGE = "Current password is incorrect.";
export const PASSWORD_LENGTH_MESSAGE = "Use a new password of 8 to 128 characters.";
export const PASSWORD_SAME_MESSAGE = "Choose a password different from the current one.";
export const TOO_MANY_ATTEMPTS_MESSAGE = "Too many attempts. Try again later.";
export const NO_PASSWORD_MESSAGE = "This account has no password sign-in.";
export const NAME_INVALID_MESSAGE = "Enter a name of 1 to 80 characters.";
export const SESSION_NOT_FOUND_MESSAGE = "Session not found.";
export const SESSION_CURRENT_MESSAGE = "Use Sign out to end this session.";

/** The reason a new password is refused, or null when it is fine. */
export function newPasswordProblem(current: string, next: string): string | null {
  if (next.length < PASSWORD_MIN || next.length > PASSWORD_MAX) return PASSWORD_LENGTH_MESSAGE;
  if (next === current) return PASSWORD_SAME_MESSAGE;
  return null;
}

/** A display name trimmed to one line, or null when empty or too long. */
export function cleanDisplayName(name: string): string | null {
  const flat = name.replace(/\s+/g, " ").trim();
  if (!flat || flat.length > NAME_MAX) return null;
  return flat;
}

/**
 * Map an error from @convex-dev/auth retrieveAccount to a user message. It
 * throws Error("InvalidSecret" | "TooManyFailedAttempts" | "InvalidAccountId").
 */
export function passwordCheckMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : "";
  if (code === "TooManyFailedAttempts") return TOO_MANY_ATTEMPTS_MESSAGE;
  if (code === "InvalidAccountId") return NO_PASSWORD_MESSAGE;
  return PASSWORD_WRONG_MESSAGE;
}

export const SESSIONS_SHOWN = 100;
/** How many session rows (newest first) a sessions list reads at most. */
export const SESSIONS_SCANNED = 500;

/** The first `limit` unexpired sessions of `newestFirst`, keeping its order. */
export function activeSessions<T extends { expirationTime: number }>(newestFirst: Iterable<T>, now: number, limit = SESSIONS_SHOWN): T[] {
  const out: T[] = [];
  for (const s of newestFirst) {
    if (s.expirationTime <= now) continue;
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}
