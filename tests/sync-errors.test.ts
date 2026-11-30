import { describe, expect, it } from "vitest";
import { MetaApiError, isInsightsUnavailable } from "../convex/lib/metaGraph";
import { fetchInstagramSync } from "../convex/lib/instagramApi";
import { fetchThreadsSync } from "../convex/lib/threadsApi";
import { mockFetch, path, type Call } from "./helpers";

// Sync must only treat "no insights for this object" (#100) as empty. Every
// other error propagates so the sync action returns before writing anything.

type Reply = { status?: number; body: unknown };
const graphErr = (status: number, code: number, message = "err"): Reply => ({ status, body: { error: { message, code } } });
const AUTH = graphErr(400, 190, "Invalid OAuth access token.");
const RATE = graphErr(400, 4, "Application request limit reached");
const UNAVAILABLE = graphErr(400, 100, "(#100) The metric is not supported for this media");

function igRoutes(over: { account?: Reply; media?: Reply } = {}) {
  return mockFetch([
    { match: (c: Call) => path(c).endsWith("/178"), replies: [{ body: { followers_count: 1000 } }] },
    { match: (c: Call) => path(c).endsWith("/178/insights"), replies: [over.account ?? { body: { data: [{ name: "reach", total_value: { value: 7 } }] } }] },
    { match: (c: Call) => path(c).endsWith("/178/media"), replies: [{ body: { data: [{ id: "m1", like_count: 5 }] } }] },
    { match: (c: Call) => path(c).endsWith("/m1/insights"), replies: [over.media ?? { body: { data: [{ name: "reach", values: [{ value: 3 }] }] } }] },
  ]);
}

function threadsRoutes(over: { account?: Reply; thread?: Reply } = {}) {
  return mockFetch([
    { match: (c: Call) => path(c).endsWith("/26"), replies: [{ body: { username: "cad" } }] },
    { match: (c: Call) => path(c).endsWith("/26/threads_insights"), replies: [over.account ?? { body: { data: [{ name: "followers_count", total_value: { value: 50 } }] } }] },
    { match: (c: Call) => path(c).endsWith("/26/threads"), replies: [{ body: { data: [{ id: "t1", text: "x" }] } }] },
    { match: (c: Call) => path(c).endsWith("/t1/insights"), replies: [over.thread ?? { body: { data: [{ name: "likes", values: [{ value: 2 }] }] } }] },
  ]);
}

const ig = (fetchFn: ReturnType<typeof mockFetch>["fetchFn"]) => fetchInstagramSync(fetchFn, { token: "T", userId: "178" });
const th = (fetchFn: ReturnType<typeof mockFetch>["fetchFn"]) => fetchThreadsSync(fetchFn, { token: "T", userId: "26" });

describe("isInsightsUnavailable", () => {
  it("matches only an invalid-request error with Graph code 100", () => {
    expect(isInsightsUnavailable(new MetaApiError("invalid", "x", { status: 400, code: 100 }))).toBe(true);
    expect(isInsightsUnavailable(new MetaApiError("invalid", "x", { status: 400, code: 803 }))).toBe(false);
    expect(isInsightsUnavailable(new MetaApiError("auth", "x", { status: 400, code: 190 }))).toBe(false);
    expect(isInsightsUnavailable(new Error("x"))).toBe(false);
  });
});

describe("Instagram sync error classification", () => {
  it("insights unavailable (#100) reads as empty, the rest of the sync still works", async () => {
    const data = await ig(igRoutes({ account: UNAVAILABLE, media: UNAVAILABLE }).fetchFn);
    expect(data.insights).toEqual({ reach: 0, impressions: 0, profileViews: 0 });
    expect(data.media[0]).toMatchObject({ id: "m1", likes: 5, reach: 0 });
  });

  it.each([
    ["auth on account insights", { account: AUTH }, "auth"],
    ["rate limit on account insights", { account: RATE }, "rate_limit"],
    ["auth on media insights", { media: AUTH }, "auth"],
    ["rate limit on media insights", { media: RATE }, "rate_limit"],
    ["server error on media insights", { media: graphErr(500, 1, "boom") }, "transient"],
  ] as const)("%s propagates as MetaApiError (no zero data returned)", async (_name, over, kind) => {
    const err = await ig(igRoutes(over).fetchFn).catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err).toMatchObject({ kind });
  });
});

describe("Threads sync error classification", () => {
  it("insights unavailable (#100) reads as empty", async () => {
    const data = await th(threadsRoutes({ account: UNAVAILABLE, thread: UNAVAILABLE }).fetchFn);
    expect(data.account).toEqual({ followers: 0, views: 0 });
    expect(data.threads[0]).toMatchObject({ id: "t1", likes: 0, views: 0 });
  });

  it.each([
    ["auth on account insights", { account: AUTH }, "auth"],
    ["rate limit on thread insights", { thread: RATE }, "rate_limit"],
    ["auth on thread insights", { thread: AUTH }, "auth"],
  ] as const)("%s propagates as MetaApiError", async (_name, over, kind) => {
    const err = await th(threadsRoutes(over).fetchFn).catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err).toMatchObject({ kind });
  });

  it("error messages are redacted", async () => {
    const leaky = graphErr(400, 190, "bad token access_token=SECRET42");
    const err = await th(threadsRoutes({ thread: leaky }).fetchFn).catch((e) => e);
    expect(String(err.message)).not.toContain("SECRET42");
  });
});
