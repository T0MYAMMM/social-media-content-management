import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { matchServerMessage, translateServerMessage } from "../lib/i18n/server-messages";
import { graphCall, MetaApiError, redactSecrets } from "../convex/lib/metaGraph";
import { connectFailureNotice } from "../convex/lib/metaOAuth";
import {
  IG_NO_SELECTION_MESSAGE,
  IG_NOT_LINKED_MESSAGE,
  IG_PERMISSIONS_DECLINED_MESSAGE,
} from "../convex/lib/metaIgAccounts";
import { exchangeCode } from "../convex/features/integrations/meta_oauth";
import { mockFetch, path } from "./helpers";

const GUIDANCE = [IG_PERMISSIONS_DECLINED_MESSAGE, IG_NO_SELECTION_MESSAGE, IG_NOT_LINKED_MESSAGE];

const TOKEN = "LONGTOKEN789";
const APP_ID = "APPID123";
const APP_SECRET = "APPSECRET456";
const SECRETS = [TOKEN, APP_SECRET, `${APP_ID}|${APP_SECRET}`, `${APP_ID}%7C${APP_SECRET}`];

describe("Instagram connect guidance messages", () => {
  it("each has a server-message rule and an Indonesian translation", () => {
    for (const message of GUIDANCE) {
      expect(matchServerMessage(message)).not.toBeNull();
      expect(translateServerMessage(message, id)).not.toBe(translateServerMessage(message, en));
    }
  });

  it("connectFailureNotice: guidance bare, everything else prefixed", () => {
    expect(connectFailureNotice(new MetaApiError("invalid", IG_NOT_LINKED_MESSAGE, { guidance: true }))).toBe(IG_NOT_LINKED_MESSAGE);
    // Same text without the flag is not treated as guidance.
    expect(connectFailureNotice(new MetaApiError("invalid", IG_NOT_LINKED_MESSAGE))).toBe(`Connection failed: ${IG_NOT_LINKED_MESSAGE}`);
    expect(connectFailureNotice(new MetaApiError("invalid", "Invalid code"))).toBe("Connection failed: Invalid code");
    expect(connectFailureNotice(new Error("x"))).toBe("Connection failed: Unexpected error talking to Meta.");
  });
});

describe("secret redaction", () => {
  const debugUrl = `https://graph.facebook.com/v23.0/debug_token?${new URLSearchParams({
    input_token: TOKEN,
    access_token: `${APP_ID}|${APP_SECRET}`,
  }).toString()}`;

  it("strips tokens from a debug_token URL and from JSON", () => {
    const text = redactSecrets(`${debugUrl} {"input_token":"${TOKEN}","access_token":"${TOKEN}","client_secret":"${APP_SECRET}"}`);
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(text).toContain("input_token=[redacted]");
    expect(text).toContain('"input_token":"[redacted]"');
  });

  it("a network error that quotes the full URL leaks no token or app secret", async () => {
    const url = `${debugUrl}&client_secret=${APP_SECRET}`;
    const fetchFn = async (u: string) => {
      throw new Error(`fetch failed: ${u}`);
    };
    const err = (await graphCall(fetchFn, url, undefined).catch((e: unknown) => e)) as MetaApiError;
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.message).toContain("debug_token");
    for (const secret of SECRETS) expect(err.message).not.toContain(secret);
  });
});

describe("exchangeCode notice", () => {
  const OLD = { ...process.env };
  const handler = (exchangeCode as unknown as { _handler: (ctx: unknown, args: unknown) => Promise<unknown> })._handler;
  const args = { platform: "instagram", accountId: "acc1", code: "CODE", redirectUri: "https://app.example/dashboard/admin/oauth/callback" };

  const ctx = () => ({
    runQuery: vi
      .fn()
      .mockResolvedValueOnce({ userId: "u1", role: "owner" })
      .mockResolvedValueOnce({ _id: "acc1", platform: "instagram", handle: "cad" }),
    runMutation: vi.fn(),
  });

  const tokenRoutes = [
    { match: (c: { body: URLSearchParams | null }) => c.body?.get("code") === "CODE", replies: [{ body: { access_token: "SHORT" } }] },
    { match: (c: { body: URLSearchParams | null }) => c.body?.get("grant_type") === "fb_exchange_token", replies: [{ body: { access_token: TOKEN } }] },
  ];

  beforeEach(() => {
    process.env.META_APP_ID = APP_ID;
    process.env.META_APP_SECRET = APP_SECRET;
    delete process.env.META_GRAPH_BASE_URL;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...OLD };
  });

  it("returns the bare notice for a guidance error", async () => {
    const { fetchFn } = mockFetch([
      ...tokenRoutes,
      { match: (c) => path(c).endsWith("/me/permissions"), replies: [{ body: { data: [{ permission: "instagram_basic", status: "granted" }] } }] },
    ]);
    vi.stubGlobal("fetch", fetchFn);
    const c = ctx();
    await expect(handler(c, args)).resolves.toEqual({ ok: false, notice: IG_PERMISSIONS_DECLINED_MESSAGE });
    expect(c.runMutation).not.toHaveBeenCalled();
  });

  it("prefixes any other error with 'Connection failed: '", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => c.body?.get("code") === "CODE", replies: [{ status: 400, body: { error: { message: "Invalid verification code", code: 100 } } }] },
    ]);
    vi.stubGlobal("fetch", fetchFn);
    await expect(handler(ctx(), args)).resolves.toEqual({ ok: false, notice: "Connection failed: Invalid verification code" });
  });
});
