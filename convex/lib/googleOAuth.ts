// Google OAuth helpers for the Photos Picker connection (per-user tokens).
// Plain functions taking `fetch` so they can be tested with a mock, the same
// pattern as lib/metaOAuth.ts. Error messages never carry the code, the client
// secret or a token: they are either a *_NOTICE (shown as is, translated on the
// client) or "Google request failed (<status and error code>)."

import { formPost, type FetchLike } from "./metaGraph";

export const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

/** The only scope Cadence asks for: the media items the user picks in the Picker. */
export const PHOTOS_PICKER_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";

// Server messages (mapped in lib/i18n/server-messages.ts; change both together).
export const GOOGLE_NOT_CONFIGURED_NOTICE =
  "Google Photos is not set up. Add GOOGLE_PHOTOS_CLIENT_ID / GOOGLE_PHOTOS_CLIENT_SECRET on the Convex deployment first.";
export const GOOGLE_KEY_REQUIRED_NOTICE = "Set TOKEN_ENCRYPTION_KEY on the server before connecting Google Photos.";
export const GOOGLE_NOT_CONNECTED_NOTICE = "Google Photos is not connected. Connect it first.";
export const GOOGLE_RECONNECT_NOTICE = "Google Photos access has expired or was revoked. Connect Google Photos again.";
export const GOOGLE_MISCONFIGURED_NOTICE =
  "Google is not configured correctly. Check GOOGLE_PHOTOS_CLIENT_ID / GOOGLE_PHOTOS_CLIENT_SECRET on the Convex deployment.";
export const GOOGLE_SCOPE_MISSING_NOTICE =
  "Cadence needs access to the photos you pick. Connect Google Photos again and allow that access.";
export const GOOGLE_PICKER_TIMEOUT_NOTICE = "The Google Photos selection timed out. Open the picker again.";
export const GOOGLE_PICKER_NOT_READY_NOTICE = "Finish picking photos in Google Photos first.";
export const GOOGLE_UNEXPECTED_NOTICE = "Unexpected error talking to Google.";

/** Text of a failed Google call that is not one of the notices. `detail` is safe (status + error code). */
export const googleRequestFailed = (detail: string) => `Google request failed (${detail}).`;

/** Longest wait for one Google request (headers and body). */
export const GOOGLE_TIMEOUT_MS = 30_000;

export type GoogleErrorKind =
  | "revoked" // invalid_grant: the grant is gone, reconnect
  | "config" // the OAuth client is wrong (invalid_client, unauthorized_client, 401 from the token endpoint)
  | "auth" // an API call was refused with 401: the access token is no longer valid
  | "scope" // the picker scope was not granted
  | "not_found" // the session (or item) is gone
  | "precondition" // e.g. mediaItems.list before the user finished picking
  | "rate_limit"
  | "transient" // network / 5xx
  | "invalid"; // anything else

/** Error raised by the Google helpers. The message is always safe to show and store. */
export class GoogleApiError extends Error {
  readonly kind: GoogleErrorKind;
  readonly status?: number;
  /** The message is a *_NOTICE that tells the user what to do. */
  readonly guidance: boolean;

  constructor(kind: GoogleErrorKind, message: string, opts: { status?: number; guidance?: boolean } = {}) {
    super(message);
    this.name = "GoogleApiError";
    this.kind = kind;
    this.status = opts.status;
    this.guidance = opts.guidance ?? false;
  }
}

/** An error code from Google's body, kept only when it is a plain identifier. */
function safeCode(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z_]{1,48}$/.test(value) ? value : undefined;
}

type GoogleErrorBody = {
  // OAuth endpoints: { error: "invalid_grant", error_description }
  // REST APIs: { error: { code, message, status: "PERMISSION_DENIED" } }
  error?: string | { code?: number; message?: string; status?: string };
};

/** Map an HTTP status + (parsed) error body to a typed error with a safe message. */
export function classifyGoogleError(status: number, body: unknown): GoogleApiError {
  const err = (body as GoogleErrorBody | undefined)?.error;
  const oauthCode = typeof err === "string" ? safeCode(err) : undefined;
  const apiStatus = typeof err === "object" && err ? safeCode(err.status) : undefined;
  const apiMessage = typeof err === "object" && err && typeof err.message === "string" ? err.message : "";
  const opts = { status };

  // Only invalid_grant means the user's grant is gone. A bad client id or
  // secret is the deployment's problem, not the user's.
  if (oauthCode === "invalid_grant") {
    return new GoogleApiError("revoked", GOOGLE_RECONNECT_NOTICE, { ...opts, guidance: true });
  }
  if (oauthCode === "invalid_client" || oauthCode === "unauthorized_client" || (typeof err === "string" && status === 401)) {
    return new GoogleApiError("config", GOOGLE_MISCONFIGURED_NOTICE, { ...opts, guidance: true });
  }
  if (status === 403 && /scope/i.test(apiMessage)) {
    return new GoogleApiError("scope", GOOGLE_SCOPE_MISSING_NOTICE, { ...opts, guidance: true });
  }
  const detail = googleRequestFailed([`HTTP ${status}`, oauthCode ?? apiStatus].filter(Boolean).join(", "));
  if (status === 401 || apiStatus === "UNAUTHENTICATED") return new GoogleApiError("auth", detail, opts);
  if (status === 404 || apiStatus === "NOT_FOUND") return new GoogleApiError("not_found", detail, opts);
  if (apiStatus === "FAILED_PRECONDITION") return new GoogleApiError("precondition", detail, opts);
  if (status === 429) return new GoogleApiError("rate_limit", detail, opts);
  if (status >= 500) return new GoogleApiError("transient", detail, opts);
  return new GoogleApiError("invalid", detail, opts);
}

/** True when the error is an AbortSignal.timeout firing. */
export const isTimeout = (e: unknown): boolean => e instanceof Error && e.name === "TimeoutError";

/**
 * Call a Google endpoint and return parsed JSON (`{}` for an empty body), or
 * throw a GoogleApiError. Every call gives up after `timeoutMs`.
 */
export async function googleCall<T>(
  fetchFn: FetchLike,
  url: string,
  init?: RequestInit,
  opts: { timeoutMs?: number } = {},
): Promise<T> {
  let res: Response;
  let text: string;
  try {
    res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(opts.timeoutMs ?? GOOGLE_TIMEOUT_MS) });
    text = await res.text();
  } catch (e) {
    // The error text may echo the URL or body; never pass it on.
    throw new GoogleApiError("transient", googleRequestFailed(isTimeout(e) ? "timed out" : "network error"));
  }
  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }
  if (!res.ok) throw classifyGoogleError(res.status, body);
  return (body ?? {}) as T;
}

/** The notice an action returns for a failed Google call. */
export function googleFailureNotice(err: unknown): string {
  return err instanceof GoogleApiError ? err.message : GOOGLE_UNEXPECTED_NOTICE;
}

export type GoogleApp = { clientId: string; clientSecret: string };

/** Consent URL: offline access (refresh token), consent every time so Google always returns one. */
export function buildGoogleAuthorizeUrl(p: { clientId: string; redirectUri: string; state: string }): string {
  const params = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: PHOTOS_PICKER_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: p.state,
  });
  return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
};

const hasPickerScope = (scope: string | undefined) => (scope ?? "").split(/\s+/).includes(PHOTOS_PICKER_SCOPE);

const expiry = (now: number, expiresIn?: number) =>
  typeof expiresIn === "number" ? now + expiresIn * 1000 : undefined;

export type GoogleTokens = {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms; undefined when Google did not report a lifetime. */
  accessTokenExpiresAt?: number;
  scope: string;
};

/** Swap an authorization code for tokens. Requires a refresh token and the picker scope. */
export async function exchangeGoogleCode(
  fetchFn: FetchLike,
  p: GoogleApp & { redirectUri: string; code: string },
  now: number = Date.now(),
): Promise<GoogleTokens> {
  const res = await googleCall<TokenResponse>(
    fetchFn,
    GOOGLE_TOKEN_URL,
    formPost({
      code: p.code,
      client_id: p.clientId,
      client_secret: p.clientSecret,
      redirect_uri: p.redirectUri,
      grant_type: "authorization_code",
    }),
  );
  if (!res.access_token) throw new GoogleApiError("invalid", googleRequestFailed("no access token"));
  if (!res.refresh_token) throw new GoogleApiError("invalid", googleRequestFailed("no refresh token"));
  if (!hasPickerScope(res.scope)) {
    throw new GoogleApiError("scope", GOOGLE_SCOPE_MISSING_NOTICE, { guidance: true });
  }
  return {
    accessToken: res.access_token,
    refreshToken: res.refresh_token,
    accessTokenExpiresAt: expiry(now, res.expires_in),
    scope: res.scope ?? PHOTOS_PICKER_SCOPE,
  };
}

export type RefreshedToken = {
  accessToken: string;
  accessTokenExpiresAt?: number;
  /** Set only when Google rotated the refresh token: store it in place of the old one. */
  refreshToken?: string;
};

/** Mint a new access token. `invalid_grant` (revoked / expired grant) throws the reconnect notice. */
export async function refreshGoogleToken(
  fetchFn: FetchLike,
  p: GoogleApp & { refreshToken: string },
  now: number = Date.now(),
): Promise<RefreshedToken> {
  const res = await googleCall<TokenResponse>(
    fetchFn,
    GOOGLE_TOKEN_URL,
    formPost({
      client_id: p.clientId,
      client_secret: p.clientSecret,
      refresh_token: p.refreshToken,
      grant_type: "refresh_token",
    }),
  );
  if (!res.access_token) throw new GoogleApiError("invalid", googleRequestFailed("no access token"));
  if (res.scope !== undefined && !hasPickerScope(res.scope)) {
    throw new GoogleApiError("scope", GOOGLE_SCOPE_MISSING_NOTICE, { guidance: true });
  }
  return {
    accessToken: res.access_token,
    accessTokenExpiresAt: expiry(now, res.expires_in),
    refreshToken: res.refresh_token && res.refresh_token !== p.refreshToken ? res.refresh_token : undefined,
  };
}

/** Revoke a token (and with it the grant) at Google. The token goes in the body, never the URL. */
export async function revokeGoogleToken(fetchFn: FetchLike, token: string): Promise<void> {
  await googleCall<unknown>(fetchFn, GOOGLE_REVOKE_URL, formPost({ token }));
}
