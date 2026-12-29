import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MetaApiError } from "../convex/lib/metaGraph";
import { classifyPublishFailure } from "../convex/lib/publishOutcome";
import { publishToInstagram } from "../convex/lib/instagramApi";
import { fetchPublishQuota } from "../convex/lib/publishQuota";
import { publishToThreads } from "../convex/lib/threadsApi";
import { connectInstagram } from "../convex/lib/metaOAuth";

// The publish helpers against the real fake-meta emulator over HTTP.
const PORT = 4097;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const poll = { sleep: async () => {}, intervalMs: 0, maxPolls: 5 };
let proc: ChildProcess;
const OLD = { ...process.env };

const setMode = (mode: string) => fetch(`${ORIGIN}/__fail?mode=${mode}`, { method: "POST" });
const publishedCount = async (): Promise<number> =>
  ((await (await fetch(`${ORIGIN}/__state`)).json()) as { published: unknown[] }).published.length;

beforeAll(async () => {
  proc = spawn("node", ["scripts/dev/fake-meta.mjs"], {
    env: { ...process.env, FAKE_META_PORT: String(PORT) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise<void>((resolve) => proc.stdout!.once("data", () => resolve()));
  process.env.META_GRAPH_BASE_URL = `${ORIGIN}/v23.0`;
  process.env.THREADS_GRAPH_BASE_URL = `${ORIGIN}/v1.0`;
});

afterAll(() => {
  proc.kill();
  process.env = { ...OLD };
});

describe("fake-meta emulator", () => {
  it("publishes to Instagram and Threads with permalinks", async () => {
    await setMode("none");
    const ig = await publishToInstagram({ fetch, poll }, { token: "T", userId: "1784" }, { caption: "hi", imageUrls: ["http://x/a.jpg"] });
    expect(ig.permalink).toContain("instagram.com/p/");
    const th = await publishToThreads({ fetch, poll }, { token: "T", userId: "26" }, { caption: "hello", imageUrls: [] });
    expect(th.permalink).toContain("threads.net");
  });

  it("modes: container -> container_error, publish -> invalid, ratelimit -> retryable", async () => {
    const run = () => publishToInstagram({ fetch, poll }, { token: "T", userId: "1784" }, { caption: "x", imageUrls: ["http://x/a.jpg"] });
    await setMode("container");
    await expect(run()).rejects.toMatchObject({ kind: "container_error" });
    await setMode("publish");
    await expect(run()).rejects.toMatchObject({ kind: "invalid", retryable: false });
    await setMode("ratelimit");
    const err = await run().catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err).toMatchObject({ kind: "rate_limit", retryable: true });
    await setMode("none");
  });

  it("ambiguous: the post goes out but the response fails, so it is reported as ambiguous", async () => {
    await setMode("ambiguous");
    for (const run of [
      () => publishToInstagram({ fetch, poll }, { token: "T", userId: "1784" }, { caption: "x", imageUrls: ["http://x/a.jpg"] }),
      () => publishToThreads({ fetch, poll }, { token: "T", userId: "26" }, { caption: "x", imageUrls: [] }),
    ]) {
      const before = await publishedCount();
      const err = await run().catch((e) => e);
      expect(err).toBeInstanceOf(MetaApiError);
      expect(err).toMatchObject({ kind: "ambiguous", retryable: false });
      expect(await publishedCount()).toBe(before + 1); // it really went out
      expect(classifyPublishFailure("publish", err, "instagram")).toMatchObject({ ambiguous: true, retryable: false });
    }
    await setMode("none");
  });

  it("counts published posts in the quota, and quota mode fails the read", async () => {
    await setMode("none");
    const read = () => fetchPublishQuota(fetch, "threads", { token: "T", userId: "26" });
    const before = await read();
    expect(before).toMatchObject({ total: 250, durationSec: 86_400 });
    await publishToThreads({ fetch, poll }, { token: "T", userId: "26" }, { caption: "one more", imageUrls: [] });
    expect((await read()).used).toBe(before.used + 1);
    expect(await fetchPublishQuota(fetch, "instagram", { token: "T", userId: "1784" })).toMatchObject({ total: 50 });
    await setMode("quota");
    await expect(read()).rejects.toMatchObject({ kind: "transient" });
    await setMode("none");
  });

  it("noaccounts: Connect finds the Instagram account through debug_token", async () => {
    const connect = () => connectInstagram(fetch, { appId: "a", appSecret: "s", redirectUri: "https://a/cb", code: "C" });
    await expect(connect()).resolves.toMatchObject({ platformUserId: "17841400000000001", username: "fake.ig" });
    await setMode("noaccounts");
    await expect(connect()).resolves.toMatchObject({ platformUserId: "17841400000000001", username: "fake.ig" });
    await setMode("none");
  });
});
