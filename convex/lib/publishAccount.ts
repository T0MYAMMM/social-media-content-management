// Which account a post goes out from. Pure: the publisher, the quota check and
// the Studio preview share it, so the preview names the account that is used.

/**
 * The first connected account with a token, else the first connected one.
 * `accounts` are one platform's accounts, oldest first (index order).
 */
export function pickPublishAccount<T extends { connected: boolean }>(
  accounts: readonly T[],
  hasToken: (account: T) => boolean,
): T | null {
  return accounts.find((a) => a.connected && hasToken(a)) ?? accounts.find((a) => a.connected) ?? null;
}
