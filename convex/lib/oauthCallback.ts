// The in-app OAuth callback route shared by every provider (Meta, Threads,
// Google). Plain TypeScript, imported by the client too.
//
// The OAuth `state` is not bound on the server: the client creates it, keeps
// it in sessionStorage and checks it on the callback before it sends the code
// to exchangeCode.

/** The in-app route providers redirect back to. Must be registered with each provider. */
export const OAUTH_CALLBACK_PATH = "/dashboard/admin/oauth/callback";

/** The deployment's SITE_URL (also used by @convex-dev/auth), when set. */
function siteUrlFromEnv(): string | undefined {
  return typeof process === "undefined" ? undefined : process.env.SITE_URL?.trim() || undefined;
}

/**
 * Reject redirect URIs that are not our callback route (defence in depth;
 * providers also whitelist). When SITE_URL is set the origin must match it too;
 * a SITE_URL that is not a URL rejects everything.
 */
export function isAllowedRedirect(redirectUri: string, siteUrl: string | undefined = siteUrlFromEnv()): boolean {
  try {
    const url = new URL(redirectUri);
    if (url.pathname !== OAUTH_CALLBACK_PATH) return false;
    return siteUrl === undefined || url.origin === new URL(siteUrl).origin;
  } catch {
    return false;
  }
}
