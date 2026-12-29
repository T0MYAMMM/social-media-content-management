import { afterEach, describe, expect, it, vi } from "vitest";
import { getForPublish } from "../convex/accounts";
import { publishQuota } from "../convex/features/integrations/quota";
import { FORBIDDEN_MESSAGE } from "../convex/lib/roles";
import { fetchPublishQuota } from "../convex/lib/publishQuota";
import { quotaLevel } from "../components/templates/personal-brand/slices/admin/studio/quotaLevel";
import { fakeConvex, handlerOf } from "./fake-convex";
import { mockFetch, path } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const creds = { token: "T", userId: "17" };
const reply = (used: unknown, config: unknown) => ({ body: { data: [{ quota_usage: used, config }] } });

describe("fetchPublishQuota", () => {
  it("reads usage and limit from each platform's own endpoint", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: () => true, replies: [reply(4, { quota_total: 100, quota_duration: 86_400 }), reply(0, { quota_total: 250 })] },
    ]);
    expect(await fetchPublishQuota(fetchFn, "instagram", creds)).toEqual({ used: 4, total: 100, durationSec: 86_400 });
    expect(await fetchPublishQuota(fetchFn, "threads", creds)).toEqual({ used: 0, total: 250, durationSec: 86_400 });
    expect(calls.map(path)).toEqual(["/v23.0/17/content_publishing_limit", "/v1.0/17/threads_publishing_limit"]);
  });
  it.each([{ data: [] }, {}, { data: [{ quota_usage: 1 }] }, { data: [{ quota_usage: "1", config: { quota_total: 50 } }] }])(
    "refuses an answer without a usable limit: %j",
    async (body) => {
      const { fetchFn } = mockFetch([{ match: () => true, replies: [{ body }] }]);
      await expect(fetchPublishQuota(fetchFn, "instagram", creds)).rejects.toMatchObject({ kind: "invalid" });
    },
  );
});

describe("publishQuota action", () => {
  const account = { _id: "socialAccounts:1", platform: "threads", connected: true, accessToken: "secret-token", platformUserId: "26" };
  const run = (row: unknown, role = "editor") =>
    handlerOf(publishQuota)(
      fakeConvex().actionCtx({
        "users:authContext": () => ({ userId: "users:1", sessionId: null, role }),
        "accounts:getForPublish": () => row,
        "accounts:setSealedToken": () => null,
      }),
      { platform: "threads" },
    );

  it("returns the quota without the token", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(reply(4, { quota_total: 250 }).body)));
    const res = await run(account);
    expect(res).toEqual({ ok: true, quota: { used: 4, total: 250, durationSec: 86_400 } });
  });
  it("is not_connected without an account or token", async () => {
    vi.stubEnv("THREADS_ACCESS_TOKEN", "");
    expect(await run(null)).toEqual({ ok: false, reason: "not_connected" });
    expect(await run({ ...account, accessToken: undefined })).toEqual({ ok: false, reason: "not_connected" });
  });
  it("is unavailable when Meta fails, and does not log the token", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    expect(await run(account)).toEqual({ ok: false, reason: "unavailable" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret-token");
    warn.mockRestore();
  });
  it("is for editors and up", async () => {
    await expect(run(account, "viewer")).rejects.toMatchObject({ data: FORBIDDEN_MESSAGE });
  });
});

describe("accounts.getForPublish", () => {
  it("picks the platform's connected account with a token", async () => {
    const f = fakeConvex();
    const add = (row: Record<string, unknown>) => f.ctx.db.insert("socialAccounts", row);
    await add({ platform: "instagram", connected: true, accessToken: "x" });
    await add({ platform: "threads", connected: true });
    const wanted = await add({ platform: "threads", connected: true, accessToken: "y" });
    expect(await handlerOf(getForPublish)(f.ctx, { platform: "threads" })).toMatchObject({ _id: wanted });
  });
});

describe("quotaLevel", () => {
  it("warns from 80% and when full", () => {
    expect([quotaLevel(39, 50), quotaLevel(40, 50), quotaLevel(50, 50), quotaLevel(51, 50)]).toEqual(["ok", "near", "full", "full"]);
  });
});
