import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MetaApiError } from "../convex/lib/metaGraph";
import { publishToInstagram } from "../convex/lib/instagramApi";
import { publishToThreads } from "../convex/lib/threadsApi";

// The publish helpers against the real fake-meta emulator over HTTP.
const PORT = 4097;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const poll = { sleep: async () => {}, intervalMs: 0, maxPolls: 5 };
let proc: ChildProcess;
const OLD = { ...process.env };

const setMode = (mode: string) => fetch(`${ORIGIN}/__fail?mode=${mode}`, { method: "POST" });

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
});
