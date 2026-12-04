import { describe, expect, it } from "vitest";
import {
  GOOGLE_MISCONFIGURED_NOTICE,
  GOOGLE_RECONNECT_NOTICE,
  GOOGLE_SCOPE_MISSING_NOTICE,
  GOOGLE_UNEXPECTED_NOTICE,
  GoogleApiError,
  PHOTOS_PICKER_SCOPE,
  buildGoogleAuthorizeUrl,
  exchangeGoogleCode,
  googleCall,
  googleFailureNotice,
  refreshGoogleToken,
  revokeGoogleToken,
} from "../convex/lib/googleOAuth";
import { isAllowedRedirect } from "../convex/lib/oauthCallback";
import { mockFetch } from "./helpers";

const APP = { clientId: "client-123", clientSecret: "shh-client-secret" };
const REDIRECT = "https://app.example/dashboard/admin/oauth/callback";
const CODE = "4/secret-auth-code";
const isToken = (c: { url: string }) => c.url === "https://oauth2.googleapis.com/token";

describe("buildGoogleAuthorizeUrl", () => {
  it("asks for offline access to the picker scope with consent every time", () => {
    const url = new URL(buildGoogleAuthorizeUrl({ clientId: APP.clientId, redirectUri: REDIRECT, state: "st-1" }));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const q = url.searchParams;
    expect(q.get("client_id")).toBe(APP.clientId);
    expect(q.get("redirect_uri")).toBe(REDIRECT);
    expect(q.get("response_type")).toBe("code");
    expect(q.get("scope")).toBe(PHOTOS_PICKER_SCOPE);
    expect(q.get("access_type")).toBe("offline");
    expect(q.get("prompt")).toBe("consent");
    expect(q.get("include_granted_scopes")).toBe("true");
    expect(q.get("state")).toBe("st-1");
    expect(url.toString()).not.toContain(APP.clientSecret);
  });

  it("shares the callback route check with Meta", () => {
    expect(isAllowedRedirect(REDIRECT)).toBe(true);
    expect(isAllowedRedirect("https://evil.example/steal")).toBe(false);
  });
});

describe("exchangeGoogleCode", () => {
  it("returns both tokens, the expiry and the scope", async () => {
    const { fetchFn, calls } = mockFetch([
      {
        match: isToken,
        replies: [
          {
            body: {
              access_token: "at-1",
              refresh_token: "rt-1",
              expires_in: 3599,
              scope: `openid ${PHOTOS_PICKER_SCOPE}`,
              token_type: "Bearer",
            },
          },
        ],
      },
    ]);
    const res = await exchangeGoogleCode(fetchFn, { ...APP, redirectUri: REDIRECT, code: CODE }, 1_000);
    expect(res).toEqual({
      accessToken: "at-1",
      refreshToken: "rt-1",
      accessTokenExpiresAt: 1_000 + 3599 * 1000,
      scope: `openid ${PHOTOS_PICKER_SCOPE}`,
    });
    expect(calls[0].method).toBe("POST");
    expect(calls[0].body?.get("grant_type")).toBe("authorization_code");
    expect(calls[0].body?.get("code")).toBe(CODE);
    expect(calls[0].body?.get("client_secret")).toBe(APP.clientSecret);
    // Secrets travel in the body, never the URL.
    expect(calls[0].url).not.toContain(CODE);
  });

  it("rejects a reply without a refresh token", async () => {
    const { fetchFn } = mockFetch([
      { match: isToken, replies: [{ body: { access_token: "at-1", expires_in: 3599, scope: PHOTOS_PICKER_SCOPE } }] },
    ]);
    await expect(exchangeGoogleCode(fetchFn, { ...APP, redirectUri: REDIRECT, code: CODE })).rejects.toThrow(
      "Google request failed (no refresh token).",
    );
  });

  it("rejects a grant without the picker scope", async () => {
    const { fetchFn } = mockFetch([
      {
        match: isToken,
        replies: [{ body: { access_token: "at-1", refresh_token: "rt-1", expires_in: 3599, scope: "openid email" } }],
      },
    ]);
    const err = await exchangeGoogleCode(fetchFn, { ...APP, redirectUri: REDIRECT, code: CODE }).catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.message).toBe(GOOGLE_SCOPE_MISSING_NOTICE);
    expect(err.guidance).toBe(true);
  });

  it("never puts the code, the secret or a token in the error text", async () => {
    const { fetchFn } = mockFetch([
      {
        match: isToken,
        replies: [
          {
            status: 400,
            body: {
              error: "invalid_request",
              error_description: `bad request ${APP.clientSecret} for code ${CODE}`,
            },
          },
        ],
      },
    ]);
    const err = await exchangeGoogleCode(fetchFn, { ...APP, redirectUri: REDIRECT, code: CODE }).catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.message).toBe("Google request failed (HTTP 400, invalid_request).");
    const notice = googleFailureNotice(err);
    for (const secret of [CODE, APP.clientSecret]) expect(notice).not.toContain(secret);
  });

  it("does not echo a network error (it may carry the request)", async () => {
    const { fetchFn } = mockFetch([{ match: isToken, replies: [new Error(`connect failed code=${CODE}`)] }]);
    const err = await exchangeGoogleCode(fetchFn, { ...APP, redirectUri: REDIRECT, code: CODE }).catch((e) => e);
    expect(err.message).toBe("Google request failed (network error).");
    expect(googleFailureNotice(new Error(`boom ${CODE}`))).toBe(GOOGLE_UNEXPECTED_NOTICE);
  });
});

describe("refreshGoogleToken", () => {
  it("returns a new access token and keeps a rotated refresh token", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: isToken, replies: [{ body: { access_token: "at-2", expires_in: 3600, refresh_token: "rt-2" } }] },
    ]);
    const res = await refreshGoogleToken(fetchFn, { ...APP, refreshToken: "rt-1" }, 5_000);
    expect(res).toEqual({ accessToken: "at-2", accessTokenExpiresAt: 5_000 + 3_600_000, refreshToken: "rt-2" });
    expect(calls[0].body?.get("grant_type")).toBe("refresh_token");
    expect(calls[0].body?.get("refresh_token")).toBe("rt-1");
  });

  it("leaves the refresh token alone when Google does not rotate it", async () => {
    const { fetchFn } = mockFetch([{ match: isToken, replies: [{ body: { access_token: "at-2", expires_in: 3600 } }] }]);
    const res = await refreshGoogleToken(fetchFn, { ...APP, refreshToken: "rt-1" });
    expect(res.refreshToken).toBeUndefined();
  });

  it("turns invalid_grant into the reconnect notice", async () => {
    const { fetchFn } = mockFetch([
      {
        match: isToken,
        replies: [{ status: 400, body: { error: "invalid_grant", error_description: "Token has been expired or revoked." } }],
      },
    ]);
    const err = await refreshGoogleToken(fetchFn, { ...APP, refreshToken: "rt-secret" }).catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.kind).toBe("revoked");
    expect(err.message).toBe(GOOGLE_RECONNECT_NOTICE);
    expect(err.message).not.toContain("rt-secret");
  });

  it("reports a bad OAuth client as misconfigured, not as a reconnect", async () => {
    for (const reply of [
      { status: 401, body: { error: "invalid_client", error_description: `secret ${APP.clientSecret} is wrong` } },
      { status: 400, body: { error: "unauthorized_client" } },
      { status: 401, body: { error: "something_else" } },
    ]) {
      const { fetchFn } = mockFetch([{ match: isToken, replies: [reply] }]);
      const err = await refreshGoogleToken(fetchFn, { ...APP, refreshToken: "rt-1" }).catch((e) => e);
      expect(err.kind).toBe("config");
      expect(err.message).toBe(GOOGLE_MISCONFIGURED_NOTICE);
      expect(err.message).not.toContain(APP.clientSecret);
    }
  });
});

describe("googleCall", () => {
  it("gives up on a request that hangs", async () => {
    const hung = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const err = await googleCall(hung, "https://photospicker.googleapis.com/v1/sessions", undefined, { timeoutMs: 20 }).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.message).toBe("Google request failed (timed out).");
  });

  it("passes an abort signal on every call", async () => {
    let signal: AbortSignal | null | undefined;
    await googleCall(async (_url, init) => {
      signal = init?.signal;
      return new Response("{}");
    }, "https://oauth2.googleapis.com/revoke");
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it("keeps an API 401 apart from a revoked grant", async () => {
    const { fetchFn } = mockFetch([
      { match: () => true, replies: [{ status: 401, body: { error: { code: 401, message: "bad token", status: "UNAUTHENTICATED" } } }] },
    ]);
    const err = await googleCall(fetchFn, "https://photospicker.googleapis.com/v1/sessions").catch((e) => e);
    expect(err.kind).toBe("auth");
    expect(err.message).toBe("Google request failed (HTTP 401, UNAUTHENTICATED).");
  });
});

describe("revokeGoogleToken", () => {
  it("posts the token in the body", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: (c) => c.url === "https://oauth2.googleapis.com/revoke", replies: [{ body: {} }] },
    ]);
    await revokeGoogleToken(fetchFn, "rt-1");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].body?.get("token")).toBe("rt-1");
    expect(calls[0].url).not.toContain("rt-1");
  });
});
