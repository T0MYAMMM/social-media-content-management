import { describe, expect, it } from "vitest";
import { validateForPublish } from "../convex/lib/publishValidate";
import { engagementX1000, mapInstagram, mapThreads, ymd } from "../convex/lib/syncMap";
import { fetchInstagramSync } from "../convex/lib/instagramApi";
import { buildAuthorizeUrl, connectInstagram, connectThreads, isAllowedRedirect } from "../convex/lib/metaOAuth";
import { mockFetch, path } from "./helpers";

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
  it("only our callback route is an allowed redirect", () => {
    expect(isAllowedRedirect("https://app.example/dashboard/admin/oauth/callback")).toBe(true);
    expect(isAllowedRedirect("https://evil.example/steal")).toBe(false);
    expect(isAllowedRedirect("not a url")).toBe(false);
  });

  it("builds dialog URLs with publish scopes", () => {
    const ig = buildAuthorizeUrl("instagram", { appId: "1", redirectUri: "https://a/cb", state: "s" });
    expect(ig).toContain("facebook.com");
    expect(decodeURIComponent(ig)).toContain("instagram_content_publish");
    const th = buildAuthorizeUrl("threads", { appId: "2", redirectUri: "https://a/cb", state: "s" });
    expect(th).toContain("threads.net/oauth/authorize");
    expect(decodeURIComponent(th)).toContain("threads_content_publish");
  });

  it("Instagram: code -> long-lived token -> IG business id (picks the matching handle)", async () => {
    const now = 1_000;
    const { fetchFn, calls } = mockFetch([
      { match: (c) => c.body?.get("code") === "CODE", replies: [{ body: { access_token: "SHORT" } }] },
      { match: (c) => c.body?.get("grant_type") === "fb_exchange_token", replies: [{ body: { access_token: "LONG", expires_in: 5184000 } }] },
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{ instagram_business_account: { id: "1", username: "other" } }, { instagram_business_account: { id: "2", username: "Cadence" } }] } }] },
    ]);
    const res = await connectInstagram(fetchFn, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "CODE", handle: "@cadence" }, now);
    expect(res).toEqual({ token: "LONG", expiresAt: now + 5184000 * 1000, platformUserId: "2", username: "Cadence" });
    expect(calls[1].body?.get("fb_exchange_token")).toBe("SHORT");
  });

  it("Instagram: errors clearly when no IG business account is linked", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => c.body?.get("code") === "CODE", replies: [{ body: { access_token: "SHORT" } }] },
      { match: (c) => c.body?.get("grant_type") === "fb_exchange_token", replies: [{ body: { access_token: "LONG", expires_in: 1 } }] },
      { match: (c) => path(c).endsWith("/me/accounts"), replies: [{ body: { data: [{}] } }] },
    ]);
    await expect(connectInstagram(fetchFn, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "CODE" })).rejects.toThrow(/No Instagram Business account/);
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
