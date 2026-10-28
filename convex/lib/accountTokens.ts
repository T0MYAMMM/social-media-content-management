// Token handling for connected social accounts. Pure functions (no Convex
// imports) so the redaction rules can be unit tested.
//
// RULE: `accessToken` lives only on the `socialAccounts` row and is read only
// by internal functions. Anything a public query/mutation returns, and anything
// exported for backup, goes through `redactAccount` / `stripSecrets` first.

import type { Id } from "../_generated/dataModel";

export const TOKEN_EXPIRING_MS = 10 * 24 * 60 * 60 * 1000; // warn 10 days out

export type AccountRow = {
  _id: Id<"socialAccounts">;
  _creationTime: number;
  platform: "instagram" | "threads";
  handle: string;
  displayName: string;
  avatarUrl: string;
  followers: number;
  following: number;
  connected: boolean;
  lastSyncedAt?: number;
  platformUserId?: string;
  accessToken?: string;
  tokenExpiresAt?: number;
};

/** Remove the secret field(s) from a row (keeps everything else, e.g. for backup). */
export function stripSecrets<T extends object>(row: T): Omit<T, "accessToken"> {
  const { accessToken: _drop, ...rest } = row as T & { accessToken?: unknown };
  void _drop;
  return rest;
}

/** What the client is allowed to see: the row minus the token, plus a `hasToken` flag. */
export type PublicAccount = Omit<AccountRow, "accessToken"> & { hasToken: boolean };

export function redactAccount(row: AccountRow): PublicAccount {
  return { ...stripSecrets(row), hasToken: typeof row.accessToken === "string" && row.accessToken.length > 0 };
}

export type TokenStatus = "disconnected" | "no_token" | "active" | "expiring" | "expired";

/**
 * - disconnected: not connected
 * - no_token: flagged connected (sample data / legacy) but never authorised via OAuth
 * - active / expiring / expired: by `tokenExpiresAt`
 */
export function tokenStatus(
  a: { connected: boolean; hasToken: boolean; tokenExpiresAt?: number },
  now: number = Date.now(),
): TokenStatus {
  if (!a.connected) return "disconnected";
  if (!a.hasToken) return "no_token";
  if (a.tokenExpiresAt === undefined) return "active";
  if (a.tokenExpiresAt <= now) return "expired";
  if (a.tokenExpiresAt - now <= TOKEN_EXPIRING_MS) return "expiring";
  return "active";
}

export type Credentials = { token: string; userId: string };

/**
 * Credentials for API calls: the account's persisted token first; the legacy
 * env vars (IG_ACCESS_TOKEN / IG_USER_ID, THREADS_ACCESS_TOKEN) remain a
 * fallback for deployments that configured them before OAuth persistence.
 */
export function resolveCredentials(
  account: Pick<AccountRow, "platform" | "connected" | "platformUserId" | "accessToken" | "tokenExpiresAt">,
  env: Record<string, string | undefined>,
  now: number = Date.now(),
): { ok: true; creds: Credentials } | { ok: false; reason: string } {
  const label = account.platform === "instagram" ? "Instagram" : "Threads";
  if (account.accessToken) {
    if (account.tokenExpiresAt !== undefined && account.tokenExpiresAt <= now) {
      return { ok: false, reason: `${label} token expired — reconnect the account.` };
    }
    if (!account.platformUserId) {
      return { ok: false, reason: `${label} account id is missing — reconnect the account.` };
    }
    return { ok: true, creds: { token: account.accessToken, userId: account.platformUserId } };
  }
  const token = account.platform === "instagram" ? env.IG_ACCESS_TOKEN : env.THREADS_ACCESS_TOKEN;
  const userId = account.platformUserId ?? (account.platform === "instagram" ? env.IG_USER_ID : "me");
  if (token && userId) return { ok: true, creds: { token, userId } };
  return { ok: false, reason: `${label} is not connected — connect it from Accounts.` };
}
