// The in-app OAuth callback route shared by every provider (Meta, Threads,
// Google). Plain TypeScript, imported by the client too.

/** The in-app route providers redirect back to. Must be registered with each provider. */
export const OAUTH_CALLBACK_PATH = "/dashboard/admin/oauth/callback";

/** Reject redirect URIs that are not our callback route (defence in depth; providers also whitelist). */
export function isAllowedRedirect(redirectUri: string): boolean {
  try {
    return new URL(redirectUri).pathname === OAUTH_CALLBACK_PATH;
  } catch {
    return false;
  }
}
