// OAuth helpers for Instagram (Facebook Login) and Threads. Plain functions
// taking `fetch` so they can be tested with a mock.

import {
  FB_OAUTH_DIALOG,
  graphBase,
  threadsBase,
  threadsOrigin,
  THREADS_OAUTH_DIALOG,
  MetaApiError,
  formPost,
  graphCall,
  type FetchLike,
} from "./metaGraph";
import { assertIgPermissions, findIgAccounts } from "./metaIgAccounts";

/** The in-app route Meta redirects back to. Must be registered in the Meta/Threads app. */
export const OAUTH_CALLBACK_PATH = "/dashboard/admin/oauth/callback";

export const IG_SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_insights",
  "instagram_manage_comments",
  "pages_show_list",
  "pages_read_engagement",
];

export const THREADS_SCOPES = [
  "threads_basic",
  "threads_content_publish",
  "threads_manage_insights",
  "threads_read_replies",
];

/** Reject redirect URIs that are not our callback route (defence in depth; Meta also whitelists). */
export function isAllowedRedirect(redirectUri: string): boolean {
  try {
    return new URL(redirectUri).pathname === OAUTH_CALLBACK_PATH;
  } catch {
    return false;
  }
}

export function buildAuthorizeUrl(
  platform: "instagram" | "threads",
  p: { appId: string; redirectUri: string; state: string },
): string {
  const params = new URLSearchParams({
    client_id: p.appId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    state: p.state,
    scope: (platform === "instagram" ? IG_SCOPES : THREADS_SCOPES).join(","),
  });
  // Facebook Login only asks again for permissions the user declined before when
  // told to. Threads documents no such parameter, so it is left out there.
  if (platform === "instagram") params.set("auth_type", "rerequest");
  return `${platform === "instagram" ? FB_OAUTH_DIALOG : THREADS_OAUTH_DIALOG}?${params.toString()}`;
}

export type ConnectResult = {
  token: string;
  /** Epoch ms; undefined when the platform did not report a lifetime. */
  expiresAt?: number;
  platformUserId: string;
  username?: string;
};

type TokenResponse = { access_token?: string; expires_in?: number; user_id?: number | string };

const expiry = (now: number, expiresIn?: number) =>
  typeof expiresIn === "number" ? now + expiresIn * 1000 : undefined;

/**
 * Instagram: code -> short-lived user token -> long-lived (~60d) token ->
 * publish permissions checked -> the Instagram professional account linked to
 * one of the user's Pages (see lib/metaIgAccounts.ts for how it is found).
 * `handle` disambiguates when several Instagram accounts are found.
 */
export async function connectInstagram(
  fetchFn: FetchLike,
  p: { appId: string; appSecret: string; redirectUri: string; code: string; handle?: string },
  now: number = Date.now(),
): Promise<ConnectResult> {
  const short = await graphCall<TokenResponse>(
    fetchFn,
    `${graphBase()}/oauth/access_token`,
    formPost({ client_id: p.appId, client_secret: p.appSecret, redirect_uri: p.redirectUri, code: p.code }),
  );
  if (!short.access_token) throw new MetaApiError("invalid", "Meta did not return an access token");

  const long = await graphCall<TokenResponse>(
    fetchFn,
    `${graphBase()}/oauth/access_token`,
    formPost({
      grant_type: "fb_exchange_token",
      client_id: p.appId,
      client_secret: p.appSecret,
      fb_exchange_token: short.access_token,
    }),
  );
  if (!long.access_token) throw new MetaApiError("invalid", "Meta did not return a long-lived token");

  await assertIgPermissions(fetchFn, long.access_token);
  const linked = await findIgAccounts(fetchFn, { token: long.access_token, appId: p.appId, appSecret: p.appSecret });
  const wanted = p.handle?.replace(/^@/, "").toLowerCase();
  const pick = linked.find((a) => a.username?.toLowerCase() === wanted) ?? linked[0];

  return {
    token: long.access_token,
    expiresAt: expiry(now, long.expires_in),
    platformUserId: pick.id,
    username: pick.username,
  };
}

/**
 * The notice exchangeCode returns for a failed connect. Guidance errors are
 * shown bare (the client translates them); anything else gets a prefix.
 */
export function connectFailureNotice(err: unknown): string {
  // MetaApiError messages are already stripped of secrets.
  if (err instanceof MetaApiError && err.guidance) return err.message;
  const msg = err instanceof MetaApiError ? err.message : "Unexpected error talking to Meta.";
  return `Connection failed: ${msg}`;
}

/** Threads: code -> short-lived token (+ user id) -> long-lived (~60d) token. */
export async function connectThreads(
  fetchFn: FetchLike,
  p: { appId: string; appSecret: string; redirectUri: string; code: string },
  now: number = Date.now(),
): Promise<ConnectResult> {
  const short = await graphCall<TokenResponse>(
    fetchFn,
    `${threadsOrigin()}/oauth/access_token`,
    formPost({
      client_id: p.appId,
      client_secret: p.appSecret,
      code: p.code,
      grant_type: "authorization_code",
      redirect_uri: p.redirectUri,
    }),
  );
  if (!short.access_token || short.user_id === undefined) {
    throw new MetaApiError("invalid", "Threads did not return an access token");
  }

  const q = new URLSearchParams({
    grant_type: "th_exchange_token",
    client_secret: p.appSecret,
    access_token: short.access_token,
  });
  const long = await graphCall<TokenResponse>(fetchFn, `${threadsBase()}/access_token?${q.toString()}`, undefined);
  if (!long.access_token) throw new MetaApiError("invalid", "Threads did not return a long-lived token");

  const t = new URLSearchParams({ fields: "id,username", access_token: long.access_token });
  const me = await graphCall<{ id?: string; username?: string }>(
    fetchFn,
    `${threadsBase()}/me?${t.toString()}`,
    undefined,
  );

  return {
    token: long.access_token,
    expiresAt: expiry(now, long.expires_in),
    platformUserId: String(me.id ?? short.user_id),
    username: me.username,
  };
}
