import { afterEach, describe, expect, it, vi } from "vitest";
import { validateForPublish } from "../convex/lib/publishValidate";
import { engagementX1000, mapInstagram, mapThreads, ymd } from "../convex/lib/syncMap";
import { fetchInstagramSync } from "../convex/lib/instagramApi";
import { MetaApiError } from "../convex/lib/metaGraph";
import { buildAuthorizeUrl, connectInstagram, connectThreads, isAllowedRedirect } from "../convex/lib/metaOAuth";
import { IG_NO_SELECTION_MESSAGE, IG_NOT_LINKED_MESSAGE, IG_PERMISSIONS_DECLINED_MESSAGE } from "../convex/lib/metaIgAccounts";
import { mockFetch, path, type Call } from "./helpers";

const base = { caption: "hi", imageCount: 1, attachedCount: 1 };

describe("validateForPublish", () => {
  it("accepts the supported shapes", () => {
    expect(validateForPublish({ platform: "instagram", format: "post", ...base })).toBeNull();
    expect(validateForPublish({ platform: "instagram", format: "carousel", ...base, imageCount: 3, attachedCount: 3 })).toBeNull();
    expect(validateForPublish({ platform: "threads", format: "thread", caption: "text only", imageCount: 0, attachedCount: 0 })).toBeNull();
  });
  it("rejects unsupported / invalid shapes", () => {
    expect(validateForPublish({ platform: "instagram", format: "reel", ...base })).toMatch(/not supported/);
    expect(validateForPublish({ platform: "instagram", format: "post", ...base, imageCount: 0, attachedCount: 0 })).toMatch(/one image/);
    expect(validateForPublish({ platform: "instagram", format: "carousel", ...base })).toMatch(/2-10/);
    expect(validateForPublish({ platform: "instagram", format: "post", ...base, attachedCount: 2 })).toMatch(/could not be found/);
    expect(validateForPublish({ platform: "threads", format: "post", caption: "a".repeat(501), imageCount: 0, attachedCount: 0 })).toMatch(/500/);
    expect(validateForPublish({ platform: "threads", format: "post", caption: " ", imageCount: 0, attachedCount: 0 })).toMatch(/text or an image/);
  });
});

describe("sync mapping", () => {
  it("ymd is the UTC day key", () => {
    expect(ymd(Date.UTC(2026, 9, 28, 23, 59))).toBe(20261028);
  });
  it("engagement is average interactions per post over followers, x100000", () => {
    expect(engagementX1000([{ likes: 40, comments: 1, shares: 1, saves: 0 }], 1000)).toBe(4200);
    expect(engagementX1000([], 1000)).toBe(0);
    expect(engagementX1000([{ likes: 1, comments: 0, shares: 0, saves: 0 }], 0)).toBe(0);
  });
  it("maps Threads metrics onto post rows", () => {
    const out = mapThreads(
      {
        profile: {},
        account: { followers: 100, views: 500 },
        threads: [{ id: "t1", text: "x", ts: 1, likes: 3, replies: 2, reposts: 1, quotes: 1, views: 90 }],
      },
      Date.UTC(2026, 0, 2),
    );
    expect(out.snapshot).toMatchObject({ date: 20260102, followers: 100, reach: 500 });
    expect(out.posts[0]).toMatchObject({ externalId: "t1", likes: 3, comments: 2, shares: 2, reach: 90 });
  });
  it("fetchInstagramSync reads profile + insights + media and tolerates failing per-media insights", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => path(c).endsWith("/178") && !c.url.includes("insights"), replies: [{ body: { followers_count: 1000, follows_count: 10, media_count: 2, username: "cad" } }] },
      { match: (c) => path(c).endsWith("/178/insights"), replies: [{ body: { data: [{ name: "reach", total_value: { value: 700 } }, { name: "views", total_value: { value: 900 } }, { name: "profile_views", total_value: { value: 12 } }] } }] },
      { match: (c) => path(c).endsWith("/178/media"), replies: [{ body: { data: [{ id: "m1", caption: "c", like_count: 5, comments_count: 1, timestamp: "2026-10-01T10:00:00+0000", media_url: "https://i/1.jpg" }, { id: "m2" }] } }] },
      { match: (c) => path(c).endsWith("/m1/insights"), replies: [{ body: { data: [{ name: "reach", values: [{ value: 300 }] }, { name: "saved", values: [{ value: 4 }] }, { name: "shares", values: [{ value: 2 }] }] } }] },
      { match: (c) => path(c).endsWith("/m2/insights"), replies: [{ status: 400, body: { error: { message: "unsupported", code: 100 } } }] },
    ]);
    const data = await fetchInstagramSync(fetchFn, { token: "T", userId: "178" });
    const { snapshot, posts } = mapInstagram(data, Date.UTC(2026, 9, 28));
    expect(snapshot).toMatchObject({ date: 20261028, followers: 1000, reach: 700, impressions: 900, profileViews: 12 });
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({ externalId: "m1", likes: 5, comments: 1, saves: 4, shares: 2, reach: 300 });
    expect(posts[1]).toMatchObject({ externalId: "m2", likes: 0, reach: 0 });
  });
});

describe("OAuth helpers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("only our callback route is an allowed redirect", () => {
    vi.stubEnv("SITE_URL", "");
    expect(isAllowedRedirect("https://app.example/dashboard/admin/oauth/callback")).toBe(true);
    expect(isAllowedRedirect("https://evil.example/steal")).toBe(false);
    expect(isAllowedRedirect("not a url")).toBe(false);
  });

  it("requires the SITE_URL origin when it is set", () => {
    vi.stubEnv("SITE_URL", "https://cadence.example");
    expect(isAllowedRedirect("https://cadence.example/dashboard/admin/oauth/callback")).toBe(true);
    expect(isAllowedRedirect("https://evil.example/dashboard/admin/oauth/callback")).toBe(false);
    expect(isAllowedRedirect("http://cadence.example/dashboard/admin/oauth/callback")).toBe(false);
    expect(isAllowedRedirect("https://cadence.example/steal")).toBe(false);
    vi.stubEnv("SITE_URL", "not a url");
    expect(isAllowedRedirect("https://cadence.example/dashboard/admin/oauth/callback")).toBe(false);
  });

  it("builds dialog URLs with publish scopes", () => {
    const ig = buildAuthorizeUrl("instagram", { appId: "1", redirectUri: "https://a/cb", state: "s" });
    expect(ig).toContain("facebook.com");
    expect(decodeURIComponent(ig)).toContain("instagram_content_publish");
    const th = buildAuthorizeUrl("threads", { appId: "2", redirectUri: "https://a/cb", state: "s" });
    expect(th).toContain("threads.net/oauth/authorize");
    expect(decodeURIComponent(th)).toContain("threads_content_publish");
  });

  it("asks Facebook Login to re-request declined Instagram permissions (Threads untouched)", () => {
    const ig = new URL(buildAuthorizeUrl("instagram", { appId: "1", redirectUri: "https://a/cb", state: "s" }));
    expect(ig.searchParams.get("auth_type")).toBe("rerequest");
    const th = new URL(buildAuthorizeUrl("threads", { appId: "2", redirectUri: "https://a/cb", state: "s" }));
    expect(th.searchParams.has("auth_type")).toBe(false);
  });

  it("Instagram: code -> long-lived token -> IG business id (picks the matching handle)", async () => {
    const now = 1_000;
    const { fetchFn, calls } = mockFetch([
      { match: (c) => c.body?.get("code") === "CODE", replies: [{ body: { access_token: "SHORT" } }] },
      { match: (c) => c.body?.get("grant_type") === "fb_exchange_token", replies: [{ body: { access_token: "LONG", expires_in: 5184000 } }] },
      permissionsRoute(),
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{ instagram_business_account: { id: "1", username: "other" } }, { instagram_business_account: { id: "2", username: "Cadence" } }] } }] },
    ]);
    const res = await connectInstagram(fetchFn, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "CODE", handle: "@cadence" }, now);
    expect(res).toEqual({ token: "LONG", expiresAt: now + 5184000 * 1000, platformUserId: "2", username: "Cadence" });
    expect(calls[1].body?.get("fb_exchange_token")).toBe("SHORT");
    expect(calls.some((c) => path(c).endsWith("/debug_token"))).toBe(false);
  });

  it("Instagram: errors clearly when Pages are shared but none has Instagram linked", async () => {
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{ id: "p1" }] } }] },
      debugTokenRoute([{ scope: "pages_show_list", target_ids: ["p1"] }]),
      { match: (c) => path(c).endsWith("/p1"), replies: [{ body: { id: "p1" } }] },
    ]);
    await expect(connectIg(fetchFn)).rejects.toThrow(IG_NOT_LINKED_MESSAGE);
  });

  it("Instagram: finds the account through instagram_basic target ids when /me/accounts is empty", async () => {
    const { fetchFn, calls } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
      debugTokenRoute([
        { scope: "pages_show_list", target_ids: ["p1"] },
        { scope: "instagram_basic", target_ids: ["178", "179"] },
      ]),
      { match: (c) => path(c).endsWith("/178"), replies: [{ body: { id: "178", username: "other" } }] },
      { match: (c) => path(c).endsWith("/179"), replies: [{ body: { id: "179", username: "Cadence" } }] },
    ]);
    const res = await connectIg(fetchFn, "@cadence");
    expect(res).toMatchObject({ token: "LONG", platformUserId: "179", username: "Cadence" });

    const debug = calls.find((c) => path(c).endsWith("/debug_token"))!;
    expect(new URL(debug.url).searchParams.get("input_token")).toBe("LONG");
    expect(new URL(debug.url).searchParams.get("access_token")).toBe("a|s");
    expect(new URL(calls.find((c) => path(c).endsWith("/179"))!.url).searchParams.get("access_token")).toBe("LONG");
    // Pages are only read when no Instagram id was shared.
    expect(calls.some((c) => path(c).endsWith("/p1"))).toBe(false);
  });

  it("Instagram: falls back to page target ids and de-duplicates by Instagram id", async () => {
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
      debugTokenRoute([
        { scope: "pages_show_list", target_ids: ["p1", "p2"] },
        { scope: "pages_read_engagement", target_ids: ["p1", "p3"] },
        { scope: "instagram_basic" },
      ]),
      { match: (c) => path(c).endsWith("/p1"), replies: [{ body: { instagram_business_account: { id: "178", username: "cad" } } }] },
      { match: (c) => path(c).endsWith("/p2"), replies: [{ body: { instagram_business_account: { id: "178", username: "cad" } } }] },
      { match: (c) => path(c).endsWith("/p3"), replies: [{ status: 400, body: { error: { message: "no access", code: 100 } } }] },
    ]);
    const res = await connectIg(fetchFn);
    expect(res).toMatchObject({ platformUserId: "178", username: "cad" });
  });

  it("Instagram: refuses when instagram_content_publish was declined", async () => {
    const { fetchFn, calls } = mockFetch([
      ...tokenRoutes(),
      permissionsRoute({ instagram_content_publish: "declined", instagram_manage_insights: "declined" }),
    ]);
    const err = await connectIg(fetchFn).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect((err as MetaApiError).message).toBe(IG_PERMISSIONS_DECLINED_MESSAGE);
    expect(calls.some((c) => path(c).endsWith("/me/accounts"))).toBe(false);
  });

  it("Instagram: refuses when instagram_basic is missing from the grant", async () => {
    const { fetchFn } = mockFetch([...tokenRoutes(), permissionsRoute({ instagram_basic: null })]);
    await expect(connectIg(fetchFn)).rejects.toThrow(IG_PERMISSIONS_DECLINED_MESSAGE);
  });

  it("Instagram: asks the user to pick a Page when Meta shared nothing", async () => {
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
      debugTokenRoute([{ scope: "instagram_basic" }, { scope: "pages_show_list", target_ids: [] }]),
    ]);
    await expect(connectIg(fetchFn)).rejects.toThrow(IG_NO_SELECTION_MESSAGE);
  });

  it("Instagram: guidance errors are flagged so the action shows them bare", async () => {
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
      debugTokenRoute([]),
    ]);
    await expect(connectIg(fetchFn)).rejects.toMatchObject({ guidance: true, message: IG_NO_SELECTION_MESSAGE });
  });

  it("Instagram: a debug_token failure falls through to the guidance message", async () => {
    for (const reply of [
      { status: 500, body: { error: { message: "boom", code: 1 } } },
      { status: 400, body: { error: { message: "bad app token", code: 190 } } },
    ]) {
      const { fetchFn } = igConnectFetch([
        { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
        { match: (c) => path(c).endsWith("/debug_token"), replies: [reply] },
      ]);
      await expect(connectIg(fetchFn)).rejects.toThrow(IG_NO_SELECTION_MESSAGE);
    }
  });

  it("Instagram: an unexpected debug_token shape falls through to the guidance message", async () => {
    for (const body of [{}, { data: {} }, { data: { granular_scopes: "x" } }, { data: { granular_scopes: [{ scope: "instagram_basic", target_ids: "178" }] } }]) {
      const { fetchFn } = igConnectFetch([
        { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
        { match: (c) => path(c).endsWith("/debug_token"), replies: [{ body }] },
      ]);
      await expect(connectIg(fetchFn)).rejects.toThrow(IG_NO_SELECTION_MESSAGE);
    }
    // Pages listed but debug_token unusable: the "not linked" guidance.
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{ id: "p1" }] } }] },
      { match: (c) => path(c).endsWith("/debug_token"), replies: [{ body: {} }] },
    ]);
    await expect(connectIg(fetchFn)).rejects.toThrow(IG_NOT_LINKED_MESSAGE);
  });

  it("Instagram: an expired token or permission error on a lookup stops the connect", async () => {
    for (const error of [{ message: "Session has expired", code: 190 }, { message: "Requires permission", code: 10 }]) {
      const { fetchFn } = igConnectFetch([
        { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
        debugTokenRoute([{ scope: "instagram_basic", target_ids: ["178", "179"] }]),
        { match: (c) => path(c).endsWith("/178"), replies: [{ status: 400, body: { error } }] },
        { match: (c) => path(c).endsWith("/179"), replies: [{ body: { id: "179", username: "cad" } }] },
      ]);
      await expect(connectIg(fetchFn)).rejects.toMatchObject({ kind: "auth", code: error.code, guidance: false });
    }
  });

  it("Instagram: when every shared target is unreadable, the error carries the last cause", async () => {
    const { fetchFn } = igConnectFetch([
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [] } }] },
      debugTokenRoute([{ scope: "pages_show_list", target_ids: ["p1", "p2"] }]),
      { match: (c) => path(c).endsWith("/p1"), replies: [{ status: 400, body: { error: { message: "first", code: 100 } } }] },
      { match: (c) => path(c).endsWith("/p2"), replies: [{ status: 404, body: { error: { message: "Unknown path", code: 803 } } }] },
    ]);
    const err = (await connectIg(fetchFn).catch((e: unknown) => e)) as MetaApiError;
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.message).not.toBe(IG_NOT_LINKED_MESSAGE);
    expect(err.message).toContain("Unknown path");
    expect(err).toMatchObject({ code: 803, guidance: false });
    expect(err.cause).toBeInstanceOf(MetaApiError);
  });

  it("Instagram: a temporary /me/permissions failure does not block the connect", async () => {
    const { fetchFn } = mockFetch([
      ...tokenRoutes(),
      { match: (c) => path(c).endsWith("/me/permissions"), replies: [{ status: 503, body: { error: { message: "down", code: 2 } } }] },
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{ instagram_business_account: { id: "178", username: "cad" } }] } }] },
    ]);
    await expect(connectIg(fetchFn)).resolves.toMatchObject({ platformUserId: "178" });
  });

  it("Threads: code -> long-lived token + user id", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => c.body?.get("grant_type") === "authorization_code", replies: [{ body: { access_token: "SHORT", user_id: 77 } }] },
      { match: (c) => c.url.includes("th_exchange_token"), replies: [{ body: { access_token: "LONG", expires_in: 100 } }] },
      { match: (c) => path(c).endsWith("/me"), replies: [{ body: { id: "77", username: "cad" } }] },
    ]);
    const res = await connectThreads(fetchFn, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "C" }, 0);
    expect(res).toEqual({ token: "LONG", expiresAt: 100_000, platformUserId: "77", username: "cad" });
  });
});

// --- Instagram connect fixtures ---------------------------------------------

type Route = { match: (c: Call) => boolean; replies: { status?: number; body: unknown }[] };

const tokenRoutes = (): Route[] => [
  { match: (c) => c.body?.get("code") === "CODE", replies: [{ body: { access_token: "SHORT" } }] },
  { match: (c) => c.body?.get("grant_type") === "fb_exchange_token", replies: [{ body: { access_token: "LONG", expires_in: 1 } }] },
];

/** `/me/permissions`: all of Connect's scopes granted, with overrides (null = not in the list). */
function permissionsRoute(overrides: Record<string, string | null> = {}): Route {
  const statuses: Record<string, string | null> = {
    instagram_basic: "granted",
    instagram_content_publish: "granted",
    instagram_manage_insights: "granted",
    pages_show_list: "granted",
    ...overrides,
  };
  const data = Object.entries(statuses)
    .filter(([, status]) => status !== null)
    .map(([permission, status]) => ({ permission, status }));
  return { match: (c) => path(c).endsWith("/me/permissions"), replies: [{ body: { data } }] };
}

const debugTokenRoute = (granular_scopes: { scope: string; target_ids?: string[] }[]): Route => ({
  match: (c) => path(c).endsWith("/debug_token"),
  replies: [{ body: { data: { is_valid: true, granular_scopes } } }],
});

/** Token exchange + granted permissions, then the given Graph routes. */
const igConnectFetch = (routes: Route[]) => mockFetch([...tokenRoutes(), permissionsRoute(), ...routes]);

const connectIg = (fetchFn: Parameters<typeof connectInstagram>[0], handle?: string) =>
  connectInstagram(fetchFn, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "CODE", handle });
