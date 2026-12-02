// Per-user in-app alert preferences. Pure (no Convex imports), tested in
// tests/notifications.test.ts. Only alerts backed by real data are listed:
//   publishFailed    - a post failed or may need checking (contentItems stage "failed")
//   publishSucceeded - a scheduled post went live (stage "published")
//   inboxNew         - new unread comments, mentions or DMs (interactions "unread")
//   tokenExpiring    - a connected account's token expires soon (socialAccounts.tokenExpiresAt)

export const NOTIFICATION_DEFAULTS = {
  publishFailed: true,
  publishSucceeded: false,
  inboxNew: true,
  tokenExpiring: true,
} as const;

export type NotificationKey = keyof typeof NOTIFICATION_DEFAULTS;
export type NotificationPrefs = Record<NotificationKey, boolean>;
export const NOTIFICATION_KEYS = Object.keys(NOTIFICATION_DEFAULTS) as NotificationKey[];

/** Stored values over the defaults; unknown or missing fields fall back. */
export function resolvePrefs(stored: Partial<Record<string, unknown>> | null | undefined): NotificationPrefs {
  const out = { ...NOTIFICATION_DEFAULTS } as NotificationPrefs;
  for (const key of NOTIFICATION_KEYS) {
    const value = stored?.[key];
    if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

/** Only the known boolean keys of an update. */
export function pickPrefs(update: Partial<Record<string, unknown>>): Partial<NotificationPrefs> {
  const out: Partial<NotificationPrefs> = {};
  for (const key of NOTIFICATION_KEYS) {
    const value = update[key];
    if (typeof value === "boolean") out[key] = value;
  }
  return out;
}
