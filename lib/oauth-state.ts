// OAuth round-trip state shared by every provider that returns to the
// callback route (app/dashboard/admin/oauth/callback). Pure functions, so the
// CSRF and redirect guards are unit tested (tests/oauth-state.test.ts).

/** sessionStorage key for the `state` we generated before leaving the app. */
export const OAUTH_STORAGE_KEY = "cadence.oauth.state";
/** sessionStorage key for the in-app path to return to after a Google connect. */
export const OAUTH_RETURN_KEY = "cadence.oauth.return";

const GOOGLE_PHOTOS_PREFIX = "google.photos.";
const META_PLATFORMS = ["instagram", "threads"] as const;

export type MetaPlatform = (typeof META_PLATFORMS)[number];

export type ParsedOAuthState =
  | { kind: "meta"; platform: MetaPlatform; accountId: string }
  | { kind: "google" }
  | { kind: "invalid" };

/** The state for a Google Photos connect: `google.photos.<nonce>`. */
export function googlePhotosState(nonce: string): string {
  return `${GOOGLE_PHOTOS_PREFIX}${nonce}`;
}

/** The state for a Meta connect: `<platform>.<accountId>.<nonce>`. */
export function metaState(platform: MetaPlatform, accountId: string, nonce: string): string {
  return `${platform}.${accountId}.${nonce}`;
}

const isMetaPlatform = (value: string): value is MetaPlatform =>
  (META_PLATFORMS as readonly string[]).includes(value);

/**
 * Reads the `state` a provider sent back. It must equal the one we stored
 * (CSRF guard) and match one of our formats; anything else is invalid.
 */
export function parseOAuthState(
  state: string | null | undefined,
  expected: string | null | undefined,
): ParsedOAuthState {
  if (!state || !expected || state !== expected) return { kind: "invalid" };

  if (state.startsWith(GOOGLE_PHOTOS_PREFIX)) {
    const nonce = state.slice(GOOGLE_PHOTOS_PREFIX.length);
    return nonce && !nonce.includes(".") ? { kind: "google" } : { kind: "invalid" };
  }

  const parts = state.split(".");
  if (parts.length !== 3) return { kind: "invalid" };
  const [platform, accountId, nonce] = parts;
  if (!isMetaPlatform(platform) || !accountId || !nonce) return { kind: "invalid" };
  return { kind: "meta", platform, accountId };
}

/**
 * The saved return path, only when it is a plain in-app dashboard path.
 * Anything else (another origin, a protocol-relative URL, a backslash trick)
 * returns null and the caller falls back to its default page.
 */
export function safeReturnPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/dashboard/")) return null;
  if (path.includes("\\") || [...path].some(isControlChar)) return null;
  return path;
}

const isControlChar = (char: string): boolean => {
  const code = char.charCodeAt(0);
  return code < 0x20 || code === 0x7f;
};
